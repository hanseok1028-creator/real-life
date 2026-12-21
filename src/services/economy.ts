import { getRegion } from '../constants/regions';
import type { CarState, Loan, Player, World } from '../types/game';
import { getAge } from './time';
import { addSkill, clamp100, formatManWon, formatWon, logTimeline, nowDateLabel } from './core';

export interface CarModel {
  id: string;
  name: string;
  price: number;
  fuelPerMonth: number;
  description: string;
}

export const CAR_MODELS: CarModel[] = [
  { id: 'compact', name: '경차 (모닝급)', price: 12_000_000, fuelPerMonth: 80_000, description: '작고 경제적인 첫 차' },
  { id: 'sedan', name: '준중형 세단', price: 28_000_000, fuelPerMonth: 130_000, description: '무난하고 편안한 가족용 세단' },
  { id: 'suv', name: 'SUV', price: 42_000_000, fuelPerMonth: 170_000, description: '넓고 힘찬 레저용 차량' },
];

export const SAVINGS_ANNUAL_RATE = 0.03;
export const LOAN_ANNUAL_RATE = 0.055;

export function getCarModel(id: string): CarModel | undefined {
  return CAR_MODELS.find((car) => car.id === id);
}

/** 월 생활비 (지역 물가·주거 형태·자녀 수 반영) */
export function monthlyLivingCost(world: World): { living: number; rent: number; total: number; breakdown: string[] } {
  const player = world.player;
  const region = getRegion(player.regionId);
  const age = getAge(player.birthDate, world.time);
  const breakdown: string[] = [];
  let living = 0;
  let rent = 0;

  if (age < 19) {
    breakdown.push('미성년 — 부모님이 생활비를 부담');
  } else if (player.housing.type === 'with_parents') {
    const isStudent = player.education.current !== null;
    if (isStudent && age < 25) {
      living = 0;
      breakdown.push('대학생 — 부모님이 생활비를 지원');
    } else {
      living = Math.round(300_000 * region.costIndex);
      breakdown.push(`부모님 집 생활비 기여 ${formatManWon(living)}`);
    }
  } else {
    living = Math.round(700_000 * region.costIndex);
    breakdown.push(`생활비(식비·교통·통신) ${formatManWon(living)}`);
  }

  if (player.housing.type === 'rent') {
    rent = player.housing.monthlyRent;
    breakdown.push(`월세 ${formatManWon(rent)}`);
  } else if (player.housing.type === 'own') {
    const upkeep = Math.round(250_000 * region.costIndex);
    rent = upkeep;
    breakdown.push(`주택 유지비 ${formatManWon(upkeep)}`);
  }

  if (player.assets.car) {
    living += player.assets.car.fuelPerMonth;
    breakdown.push(`자동차 유지비 ${formatManWon(player.assets.car.fuelPerMonth)}`);
  }

  const children = Object.values(world.npcs).filter((npc) => npc.kind === 'child' && npc.alive && npc.age < 20);
  if (children.length > 0) {
    const childCost = children.length * Math.round(350_000 * region.costIndex);
    living += childCost;
    breakdown.push(`자녀 양육비 ${formatManWon(childCost)}`);
  }

  return { living, rent, total: living + rent, breakdown };
}

/** 월급 실수령액 (세금 3.3% 원천징수) */
export function netSalary(gross: number): { gross: number; tax: number; net: number } {
  const tax = Math.round(gross * 0.033);
  return { gross, tax, net: gross - tax };
}

/** 은행 대출 한도 */
export function loanLimit(world: World): number {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  if (age < 19) return 0;
  const income = player.career.status === 'employed' ? player.career.salaryMonthly : 0;
  const base = 3_000_000 + income * 12 * 0.4 + (player.savings > 0 ? player.savings * 0.5 : 0);
  const existingDebt = player.loans.reduce((sum, loan) => sum + loan.balance, 0);
  return Math.max(0, Math.round((base - existingDebt) / 100_000) * 100_000);
}

export function calculateMonthlyPayment(principal: number, annualRate: number, months: number): number {
  if (principal <= 0 || months <= 0) return 0;
  const r = annualRate / 12;
  if (r === 0) return Math.round(principal / months);
  const payment = (principal * r * (1 + r) ** months) / ((1 + r) ** months - 1);
  return Math.round(payment / 10_000) * 10_000;
}

export function takeLoan(world: World, amount: number, termMonths = 36): { ok: boolean; message: string } {
  const limit = loanLimit(world);
  const rounded = Math.floor(amount / 100_000) * 100_000;
  if (rounded < 1_000_000) return { ok: false, message: '대출은 최소 100만 원부터 가능합니다.' };
  if (rounded > limit) return { ok: false, message: `대출 한도(${formatManWon(limit)})를 초과했습니다.` };
  const loan: Loan = {
    id: `loan_${world.player.loans.length + 1}_${world.time.year}`,
    name: '은행 신용대출',
    balance: rounded,
    annualRate: LOAN_ANNUAL_RATE,
    monthlyPayment: calculateMonthlyPayment(rounded, LOAN_ANNUAL_RATE, termMonths),
    startedDate: nowDateLabel(world),
  };
  world.player.loans.push(loan);
  world.player.money += rounded;
  addSkill(world, 'finance', 2);
  logTimeline(world, 'money', `은행에서 ${formatManWon(rounded)}을 대출받았다. (연 ${(LOAN_ANNUAL_RATE * 100).toFixed(1)}%, ${termMonths}개월)`, `월 상환액 ${formatWon(loan.monthlyPayment)}`);
  return { ok: true, message: `${formatManWon(rounded)} 대출 실행 — 월 상환액 ${formatWon(loan.monthlyPayment)}` };
}

export function repayLoan(world: World, loanId: string, amount: number): { ok: boolean; message: string } {
  const loan = world.player.loans.find((item) => item.id === loanId);
  if (!loan) return { ok: false, message: '대출을 찾을 수 없습니다.' };
  const available = world.player.money + world.player.savings;
  if (available < amount) return { ok: false, message: '상환할 돈이 부족합니다.' };
  const pay = Math.min(amount, loan.balance);
  // 현금 우선, 부족하면 예금에서
  const fromCash = Math.min(world.player.money, pay);
  world.player.money -= fromCash;
  const rest = pay - fromCash;
  if (rest > 0) world.player.savings -= rest;
  world.player.totalSpent += pay;
  loan.balance -= pay;
  addSkill(world, 'finance', 3);
  if (loan.balance <= 0) {
    world.player.loans = world.player.loans.filter((item) => item.id !== loan.id);
    logTimeline(world, 'money', `${formatManWon(pay)}을 상환해 대출을 모두 갚았다.`, '빚 청산');
    return { ok: true, message: `대출을 모두 갚았습니다! (${formatManWon(pay)})` };
  }
  logTimeline(world, 'money', `${loan.name} ${formatManWon(pay)}을 상환했다.`, `남은 잔액 ${formatWon(loan.balance)}`);
  return { ok: true, message: `${formatManWon(pay)} 상환 완료 — 남은 잔액 ${formatManWon(loan.balance)}` };
}

export function depositToSavings(world: World, amount: number): { ok: boolean; message: string } {
  const rounded = Math.floor(amount / 10_000) * 10_000;
  if (rounded < 10_000) return { ok: false, message: '예금은 1만 원부터 넣을 수 있습니다.' };
  if (world.player.money < rounded) return { ok: false, message: '가진 현금이 부족합니다.' };
  world.player.money -= rounded;
  world.player.savings += rounded;
  addSkill(world, 'finance', 1);
  logTimeline(world, 'money', `예금에 ${formatManWon(rounded)}을 넣었다. (연 ${(SAVINGS_ANNUAL_RATE * 100).toFixed(1)}% 이자)`, `예금 잔액 ${formatWon(world.player.savings)}`);
  return { ok: true, message: `예금 ${formatManWon(rounded)} 입금 완료` };
}

export function withdrawFromSavings(world: World, amount: number): { ok: boolean; message: string } {
  const rounded = Math.floor(amount / 10_000) * 10_000;
  if (rounded < 10_000) return { ok: false, message: '출금은 1만 원부터 가능합니다.' };
  if (world.player.savings < rounded) return { ok: false, message: '예금 잔액이 부족합니다.' };
  world.player.savings -= rounded;
  world.player.money += rounded;
  logTimeline(world, 'money', `예금에서 ${formatManWon(rounded)}을 출금했다.`, `예금 잔액 ${formatWon(world.player.savings)}`);
  return { ok: true, message: `예금 ${formatManWon(rounded)} 출금 완료` };
}

/** 월간 정산: 이자 → 대출 상환 → 생활비·월세 */
export function processMonthlyFinance(world: World): void {
  const player = world.player;
  const region = getRegion(player.regionId);

  // 1) 예금 이자
  if (player.savings > 0) {
    const interest = Math.round((player.savings * SAVINGS_ANNUAL_RATE) / 12);
    if (interest > 0) {
      player.savings += interest;
      logTimeline(world, 'money', `예금 이자 ${formatWon(interest)}이 붙었다.`, `예금 잔액 ${formatWon(player.savings)}`);
    }
  }

  const ageNow = getAge(player.birthDate, world.time);
  const isStudent = player.education.current !== null;

  // 2) 대출 상환 (재학 중 학자금 대출은 상환 유예, 돈이 부족하면 연체 처리)
  for (const loan of [...player.loans]) {
    if (loan.balance <= 0) continue;
    if (isStudent && ageNow < 25 && player.career.status !== 'employed' && loan.name.includes('학자금')) {
      continue; // 졸업 후 상환 시작 (유예)
    }
    const interest = Math.round((loan.balance * loan.annualRate) / 12);
    const payment = Math.min(loan.monthlyPayment, loan.balance + interest);
    if (player.money + player.savings < payment) {
      logTimeline(world, 'money', `${loan.name} 자동 상환 실패 — 잔고 부족`, `필요 ${formatWon(payment)} · 잔액 ${formatWon(loan.balance)}`);
      continue;
    }
    payFromAssets(world, payment);
    const principalPaid = payment - interest;
    loan.balance -= principalPaid;
    player.totalSpent += payment;
    logTimeline(world, 'money', `${loan.name} 자동 상환 ${formatWon(payment)}`, `이자 ${formatWon(interest)} · 남은 원금 ${formatWon(Math.max(0, loan.balance))}`);
    if (loan.balance <= 0) {
      player.loans = player.loans.filter((item) => item.id !== loan.id);
      logTimeline(world, 'money', `${loan.name}을 모두 갚았다.`, '대출 완납');
    }
  }

  // 3) 생활비·월세 — 가진 돈 안에서만 지출한다 (마이너스 잔고 방지)
  const cost = monthlyLivingCost(world);
  if (cost.total > 0) {
    const available = Math.max(0, player.money + player.savings);
    const paid = Math.min(cost.total, available);
    if (paid > 0) {
      payFromAssets(world, paid);
      player.totalSpent += paid;
    }
    if (paid >= cost.total) {
      logTimeline(world, 'money', `월 생활비 ${formatManWon(cost.total)} 지출`, cost.breakdown.join(' · '));
    } else if (paid > 0) {
      logTimeline(world, 'money', `월 생활비 ${formatManWon(cost.total)} 중 ${formatManWon(paid)}만 지출했다.`, `잔고 부족으로 ${formatManWon(cost.total - paid)} 미납 · ${region.shortName}`);
    } else {
      logTimeline(world, 'money', `월 생활비 ${formatManWon(cost.total)}을 낼 돈이 없어 미납했다.`, `${region.shortName} 물가 지수 ${region.costIndex}`);
    }
  }

  // 4) 자녀 학비(미성년 자녀가 있으면)
  const children = Object.values(world.npcs).filter((npc) => npc.kind === 'child' && npc.alive);
  for (const child of children) {
    if (child.age >= 7 && child.age <= 18 && ageNow >= 19) {
      const fee = Math.round(150_000 * region.costIndex);
      const available = Math.max(0, player.money + player.savings);
      const paid = Math.min(fee, available);
      if (paid > 0) {
        payFromAssets(world, paid);
        player.totalSpent += paid;
      }
      logTimeline(world, 'money', `${child.name} 양육·교육비 ${formatManWon(paid)} 지출${paid < fee ? ' (일부 미납)' : ''}`);
    }
  }

  // 5) 재산세 (매년 12월, 가진 돈 안에서)
  if (world.time.month === 12 && (player.assets.homeValue > 0 || player.assets.car)) {
    const propertyTax = Math.round((player.assets.homeValue * 0.001 + (player.assets.car ? player.assets.car.value * 0.002 : 0)) / 1000) * 1000;
    if (propertyTax > 0) {
      const paid = Math.min(propertyTax, Math.max(0, player.money + player.savings));
      if (paid > 0) {
        payFromAssets(world, paid);
        player.totalSpent += paid;
      }
      logTimeline(world, 'money', `재산세 ${formatManWon(paid)} 납부`, `주택·자동차 보유세${paid < propertyTax ? ' (일부 미납)' : ''}`);
    }
  }
}

/** 현금이 부족하면 예금에서 꺼내 쓴다. 가진 돈을 넘는 금액은 절대 음수 잔고로 만들지 않는다. */
export function payFromAssets(world: World, amount: number): void {
  const player = world.player;
  const total = Math.max(0, player.money) + Math.max(0, player.savings);
  const pay = Math.min(Math.max(0, amount), total);
  if (player.money >= pay) {
    player.money -= pay;
    return;
  }
  const fromCash = Math.max(0, player.money);
  const rest = pay - fromCash;
  player.money = 0;
  player.savings = Math.max(0, player.savings - rest);
}

/** 월급 지급 (매월 25일) */
export function payMonthlySalary(world: World): void {
  const player = world.player;
  if (player.career.status !== 'employed') return;
  const required = player.workDaysRequired || 20;
  const attended = Math.min(player.workDaysThisMonth, required);
  const ratio = required > 0 ? attended / required : 0;
  // 출산/육아휴직 등으로 한 번도 못 나간 경우에도 기본급 일부 보장? 실업 아님 — 비율 지급
  const gross = Math.round(player.career.salaryMonthly * ratio);
  if (gross <= 0) {
    logTimeline(world, 'career', '이번 달 출근 기록이 없어 월급이 지급되지 않았다.', `필요 출근일 ${required}일`);
    player.workDaysThisMonth = 0;
    return;
  }
  const { tax, net } = netSalary(gross);
  player.money += net;
  player.totalEarned += gross;
  logTimeline(
    world,
    'money',
    `월급 실수령 ${formatWon(net)} (세전 ${formatWon(gross)}, 출근 ${attended}/${required}일)`,
    `소득세 등 원천징수 ${formatWon(tax)}`,
  );
  player.workDaysThisMonth = 0;
  addSkill(world, 'finance', 1);
}

/** 주간 용돈 (월요일, 미성년 자녀) */
export function payWeeklyAllowance(world: World): void {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  if (age < 6 || age >= 19) return;
  if (player.housing.type !== 'with_parents') return;
  const tier = String(world.flags.familyTier ?? 'normal');
  const base: Record<string, number> = {
    very_poor: 1_000,
    poor: 3_000,
    normal: 7_000,
    comfortable: 15_000,
    rich: 30_000,
  };
  const ageFactor = age < 13 ? 0.6 : 1;
  const allowance = Math.round(((base[tier] ?? 7_000) * ageFactor) / 100) * 100;
  if (allowance <= 0) return;
  player.money += allowance;
  player.totalEarned += allowance;
  logTimeline(world, 'money', `부모님께 용돈 ${formatWon(allowance)}을 받았다.`, `가정환경: ${String(world.flags.familyTierLabel ?? '보통')}`);
}

export function buyCar(world: World, modelId: string): { ok: boolean; message: string } {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  if (age < 19) return { ok: false, message: '자동차는 성인(만 19세)부터 살 수 있습니다.' };
  if (player.assets.car) return { ok: false, message: '이미 차가 있습니다. (차 교체는 아직 지원하지 않습니다)' };
  if (!player.career.certifications.includes('운전면허')) {
    return { ok: false, message: '운전면허가 필요합니다. (자격증: 운전면허 취득)' };
  }
  const model = getCarModel(modelId);
  if (!model) return { ok: false, message: '차종을 찾을 수 없습니다.' };
  if (player.money + player.savings < model.price) {
    return { ok: false, message: `돈이 부족합니다. (필요 ${formatManWon(model.price)})` };
  }
  payFromAssets(world, model.price);
  player.totalSpent += model.price;
  const car: CarState = { name: model.name, value: model.price, purchasedDate: nowDateLabel(world), fuelPerMonth: model.fuelPerMonth };
  player.assets.car = car;
  logTimeline(world, 'money', `${model.name}을(를) 구매했다.`, `${formatManWon(model.price)} · 월 유지비 ${formatManWon(model.fuelPerMonth)}`);
  addSkill(world, 'finance', 2);
  return { ok: true, message: `${model.name} 구매 완료!` };
}

export function buyHome(world: World): { ok: boolean; message: string } {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  if (age < 19) return { ok: false, message: '집은 성인(만 19세)부터 살 수 있습니다.' };
  if (player.housing.type === 'own') return { ok: false, message: '이미 내 집이 있습니다.' };
  const region = getRegion(player.regionId);
  const price = region.housePrice;
  if (player.money + player.savings < price) {
    return { ok: false, message: `자금이 부족합니다. (${region.shortName} 집값 ${formatManWon(price)})` };
  }
  payFromAssets(world, price);
  player.totalSpent += price;
  player.assets.homeValue = price;
  player.housing = {
    type: 'own',
    deposit: 0,
    monthlyRent: 0,
    regionId: player.regionId,
    name: `${region.shortName} 우리 집`,
    contractEndDate: null,
  };
  logTimeline(world, 'milestone', `${region.shortName}에 내 집을 마련했다!`, `${formatManWon(price)} · ${region.name}`);
  addSkill(world, 'finance', 8);
  return { ok: true, message: `내 집 마련 완료! (${formatManWon(price)})` };
}

export function rentHome(world: World, regionId: World['player']['regionId']): { ok: boolean; message: string } {
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  if (age < 19) return { ok: false, message: '독립은 성인(만 19세)부터 가능합니다.' };
  if (player.housing.type === 'rent' && player.housing.regionId === regionId) {
    return { ok: false, message: '이미 이 지역에서 월세로 살고 있습니다.' };
  }
  const region = getRegion(regionId);
  const deposit = Math.round(region.housePrice * 0.1 / 100_000) * 100_000;
  const rent = region.rentMonthly;
  if (player.money + player.savings < deposit) {
    return { ok: false, message: `보증금이 부족합니다. (${formatManWon(deposit)} 필요)` };
  }
  payFromAssets(world, deposit);
  // 보증금은 자산(보증금)으로 남지만 현금 흐름에서 빠진다
  player.housing = {
    type: 'rent',
    deposit,
    monthlyRent: rent,
    regionId,
    name: `${region.shortName} 월세방`,
    contractEndDate: null,
  };
  player.totalSpent += deposit;
  logTimeline(world, 'milestone', `${region.shortName}에서 독립했다! 월세방 계약`, `보증금 ${formatManWon(deposit)} · 월세 ${formatManWon(rent)}`);
  addSkill(world, 'finance', 3);
  return { ok: true, message: `${region.shortName} 월세방 계약 완료 — 보증금 ${formatManWon(deposit)}, 월세 ${formatManWon(rent)}` };
}

export function moveBackHome(world: World): { ok: boolean; message: string } {
  const player = world.player;
  if (player.housing.type === 'with_parents') return { ok: false, message: '이미 부모님 집에 살고 있습니다.' };
  if (player.housing.type === 'own') return { ok: false, message: '내 집이 있으면 그곳이 집입니다.' };
  const refund = player.housing.deposit;
  if (refund > 0) player.money += refund;
  player.housing = {
    type: 'with_parents',
    deposit: 0,
    monthlyRent: 0,
    regionId: player.birthRegionId,
    name: '부모님 집',
    contractEndDate: null,
  };
  logTimeline(world, 'milestone', '독립 생활을 접고 부모님 집으로 돌아왔다.', refund > 0 ? `보증금 ${formatManWon(refund)} 환급` : undefined);
  return { ok: true, message: '부모님 집으로 돌아왔습니다.' };
}

/** 봉사·기부 등 플레이어 지출을 처리한다 */
export function spendOnWorld(world: World, amount: number, reason: string): boolean {
  if (world.player.money + world.player.savings < amount) return false;
  payFromAssets(world, amount);
  world.player.totalSpent += amount;
  logTimeline(world, 'money', reason, `${formatManWon(amount)} 지출`);
  return true;
}

export function moneySummary(world: World): string {
  const player: Player = world.player;
  return `현금 ${formatWon(player.money)} · 예금 ${formatWon(player.savings)} · 부채 ${formatWon(player.loans.reduce((s, l) => s + l.balance, 0))}`;
}

export function savingsGoalProgress(world: World): number {
  return clamp100((world.player.savings / 10_000_000) * 100);
}
