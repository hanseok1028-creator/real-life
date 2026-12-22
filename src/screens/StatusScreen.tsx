import { useState } from 'react';
import { AbilityBar } from '../components/AbilityBar';
import { NpcAvatar } from '../components/NpcAvatar';
import { ScreenHeader } from '../components/ScreenHeader';
import { ABILITIES, SKILLS } from '../constants/abilities';
import { CERTIFICATIONS, SCHOOL_LEVEL_LABEL } from '../constants/education';
import { JOBS } from '../constants/jobs';
import { LIFE_STAGES, getLifeStage } from '../constants/lifeStages';
import { getPlace } from '../constants/places';
import { getRegion } from '../constants/regions';
import { PERSONALITY_TRAITS, TALENTS } from '../constants/traits';
import { GOAL_CATALOG } from '../constants/goals';
import { CAR_MODELS, monthlyLivingCost, loanLimit, netSalary } from '../services/economy';
import { educationSummary } from '../services/education';
import { careerSummary, jobRequirementCheck, jobsForRegion, workHoursLabel } from '../services/career';
import { getAge, daysInMonth, weekdayIndex, formatDateLabel, dayIndex as gameDayIndex } from '../services/time';
import { getTodaySchedule } from '../services/world';
import { getActions } from '../services/actions';
import { npcKindLabel, relationTone } from '../services/relations';
import { householdWealth } from '../services/character';
import { useGameState } from '../state/useGameState';
import { useBackLayer } from '../state/BackNavigation';
import type { Npc, RegionId, TimelineCategory, World } from '../types/game';
import { formatKoreanMoney, formatTime } from '../utils/format';

type StatusTab = 'abilities' | 'family' | 'school' | 'economy' | 'records';

const TABS: { id: StatusTab; label: string }[] = [
  { id: 'abilities', label: '능력치' },
  { id: 'family', label: '가족' },
  { id: 'school', label: '학교·직업' },
  { id: 'economy', label: '경제' },
  { id: 'records', label: '기록' },
];

const TIMELINE_FILTERS: { id: string; label: string; cats: TimelineCategory[] | null }[] = [
  { id: 'all', label: '전체', cats: null },
  { id: 'family', label: '가족', cats: ['family', 'birth'] },
  { id: 'school', label: '학교', cats: ['school'] },
  { id: 'career', label: '직업', cats: ['career', 'money'] },
  { id: 'relation', label: '관계', cats: ['relation'] },
  { id: 'travel', label: '여행', cats: ['travel'] },
  { id: 'health', label: '건강', cats: ['health'] },
];

export function StatusScreen() {
  const { state } = useGameState();
  const world = state.world;
  const [tab, setTab] = useState<StatusTab>('abilities');
  // 뒤로가기: 다른 상태 소분류 탭에 있으면 능력치 탭으로 돌아간다
  useBackLayer(tab !== 'abilities', () => setTab('abilities'));
  if (!world) return null;
  const player = world.player;
  const age = getAge(player.birthDate, world.time);

  return (
    <main className="screen sub-screen" aria-label="상태 화면">
      <ScreenHeader title="상태" subtitle={`${player.name} · ${age}세 · ${getLifeStage(player.stage).label}`} />
      <div className="subtabs" role="tablist" aria-label="상태 항목">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={`subtabs__button${tab === item.id ? ' is-active' : ''}`}
            data-status-tab={item.id}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="screen-scroll">
        {tab === 'abilities' ? <AbilitiesTab world={world} /> : null}
        {tab === 'family' ? <FamilyTab world={world} /> : null}
        {tab === 'school' ? <SchoolCareerTab world={world} /> : null}
        {tab === 'economy' ? <EconomyTab world={world} /> : null}
        {tab === 'records' ? <RecordsTab world={world} /> : null}
      </div>
    </main>
  );
}

/* ------------------------------------------------------------------ */
/* 능력치 탭                                                           */
/* ------------------------------------------------------------------ */

function AbilitiesTab({ world }: { world: World }) {
  const player = world.player;
  const stageIndex = LIFE_STAGES.findIndex((stage) => stage.id === player.stage);
  const personalityLabels = player.personality.map((id) => PERSONALITY_TRAITS.find((t) => t.id === id)?.label ?? id);
  const talentLabels = player.talents.map((id) => TALENTS.find((t) => t.id === id)?.label ?? id);

  return (
    <>
      <section className="card" aria-labelledby="life-stage-title">
        <div className="card__head">
          <h2 id="life-stage-title">인생 단계</h2>
          <span className="card__meta">
            {stageIndex + 1} / {LIFE_STAGES.length}단계
          </span>
        </div>
        <ol className="life-stages life-stages--compact">
          {LIFE_STAGES.map((stage, index) => {
            const isCurrent = stage.id === player.stage;
            const isPassed = index < stageIndex;
            return (
              <li key={stage.id} className={`life-stages__item${isCurrent ? ' is-current' : ''}${isPassed ? ' is-passed' : ''}`} aria-current={isCurrent ? 'step' : undefined}>
                <span className="life-stages__index">{index + 1}</span>
                <div className="life-stages__body">
                  <div className="life-stages__line">
                    <strong>{stage.label}</strong>
                    <span className="life-stages__age">{stage.ageRange}</span>
                  </div>
                </div>
                {isCurrent ? <span className="life-stages__now">현재</span> : null}
              </li>
            );
          })}
        </ol>
      </section>

      <section className="card" aria-labelledby="abilities-title">
        <div className="card__head">
          <h2 id="abilities-title">핵심 능력치</h2>
          <span className="card__meta">0~100 · 실제 현재 값</span>
        </div>
        <div className="abilities">
          {ABILITIES.map((ability) => (
            <AbilityBar key={ability.key} ability={ability} value={Math.round(player.abilities[ability.key])} />
          ))}
        </div>
        <p className="card__foot">능력치는 행동·학교·직업·사건·유전 특성에 따라 계속 변합니다.</p>
      </section>

      <section className="card" aria-labelledby="emotion-title">
        <div className="card__head">
          <h2 id="emotion-title">감정 · 정신 상태</h2>
          <span className="tone-pill">{player.emotion.label}</span>
        </div>
        <div className="meter-list">
          <Meter label="기분" value={player.emotion.mood} tone="mint" suffix={player.emotion.label} />
          <Meter label="스트레스" value={player.emotion.stress} tone="rose" />
          <Meter label="배고픔" value={player.needs.hunger} tone="amber" />
          <Meter label="활력" value={player.needs.energy} tone="sky" />
          <Meter label="청결" value={player.needs.cleanliness} tone="indigo" />
        </div>
        {player.healthConditions.length > 0 ? (
          <p className="inline-note">🩺 현재 병환: {player.healthConditions.join(', ')}</p>
        ) : (
          <p className="inline-note">🩺 특별한 병환 없음</p>
        )}
      </section>

      <section className="card" aria-labelledby="traits-title">
        <div className="card__head">
          <h2 id="traits-title">성격 · 재능 · 유전 특성</h2>
          <span className="card__meta">능력치와 별도 관리</span>
        </div>
        <dl className="detail-list">
          <div className="detail-list__row">
            <dt>성격</dt>
            <dd>
              <ChipRow labels={personalityLabels} />
            </dd>
          </div>
          <div className="detail-list__row">
            <dt>재능</dt>
            <dd>
              <ChipRow labels={talentLabels} />
            </dd>
          </div>
          <div className="detail-list__row">
            <dt>유전·가족 특성</dt>
            <dd>
              {player.geneticTraits.length === 0 ? (
                <span className="muted-text">특별한 유전 특성 없음</span>
              ) : (
                <ul className="trait-detail-list">
                  {player.geneticTraits.map((trait) => (
                    <li key={trait.id}>
                      <strong>{trait.label}</strong>
                      <span>{trait.description}</span>
                    </li>
                  ))}
                </ul>
              )}
            </dd>
          </div>
          <div className="detail-list__row">
            <dt>평판</dt>
            <dd>
              {player.reputation.label} <span className="muted-text">({player.reputation.score}/100)</span>
            </dd>
          </div>
        </dl>
        <p className="card__foot">부모에게서 물려받은 특성은 성장 속도와 건강·수명에 영향을 줍니다.</p>
      </section>

      <section className="card" aria-labelledby="skills-title">
        <div className="card__head">
          <h2 id="skills-title">숙련도</h2>
          <span className="card__meta">행동으로 성장</span>
        </div>
        <div className="meter-list meter-list--two">
          {SKILLS.map((skill) => (
            <Meter key={skill.id} label={skill.label} value={player.skills[skill.id] ?? 0} tone="indigo" compact />
          ))}
        </div>
      </section>

      <section className="card" aria-labelledby="exp-title">
        <div className="card__head">
          <h2 id="exp-title">경험</h2>
          <span className="card__meta">{player.experiences.length}종</span>
        </div>
        {player.experiences.length === 0 ? (
          <p className="muted-text">아직 경험이 없습니다.</p>
        ) : (
          <ul className="exp-list">
            {[...player.experiences]
              .sort((a, b) => b.count - a.count)
              .slice(0, 14)
              .map((exp) => (
                <li key={exp.id} className="exp-item">
                  <span>{exp.label}</span>
                  <strong>{exp.count}회</strong>
                </li>
              ))}
          </ul>
        )}
      </section>
    </>
  );
}

function Meter({ label, value, tone, suffix, compact }: { label: string; value: number; tone: string; suffix?: string; compact?: boolean }) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={`meter${compact ? ' meter--compact' : ''}`}>
      <div className="meter__head">
        <span>{label}</span>
        <strong>
          {clamped}
          {suffix ? <em> · {suffix}</em> : null}
        </strong>
      </div>
      <div className="meter__track" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={clamped}>
        <div className={`meter__fill meter__fill--${tone}`} style={{ width: `${clamped}%` }} />
      </div>
    </div>
  );
}

function ChipRow({ labels }: { labels: string[] }) {
  if (labels.length === 0) return <span className="muted-text">없음</span>;
  return (
    <span className="chip-row">
      {labels.map((label) => (
        <span key={label} className="chip">
          {label}
        </span>
      ))}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* 가족 탭                                                             */
/* ------------------------------------------------------------------ */

const NPC_ABILITY_LABELS: { key: keyof Npc['abilities']; label: string }[] = [
  { key: 'health', label: '건강' },
  { key: 'stamina', label: '체력' },
  { key: 'intelligence', label: '지능' },
  { key: 'social', label: '사회성' },
  { key: 'appearance', label: '외모' },
  { key: 'confidence', label: '자신감' },
  { key: 'resilience', label: '회복력' },
  { key: 'technical', label: '기술' },
];

function FamilyTab({ world }: { world: World }) {
  const player = world.player;
  const [selectedId, setSelectedId] = useState<string>(() => (world.npcs.parent_mother ? 'parent_mother' : Object.keys(world.npcs)[0] ?? ''));
  const npcs = Object.values(world.npcs);
  const parents = npcs.filter((npc) => npc.kind === 'parent');
  const siblings = npcs.filter((npc) => npc.kind === 'sibling');
  const spouse = npcs.find((npc) => npc.kind === 'spouse');
  const lover = npcs.find((npc) => npc.kind === 'lover');
  const children = npcs.filter((npc) => npc.kind === 'child');
  const selected = world.npcs[selectedId] ?? parents[0];
  const relation = selected ? world.relations[selected.id] : undefined;

  const familyCard = (npc: Npc, highlight = false) => {
    const isPlayer = false;
    void isPlayer;
    const rel = relationTone(world.relations[npc.id]);
    return (
      <button
        key={npc.id}
        type="button"
        className={`tree-node${selected?.id === npc.id ? ' is-selected' : ''}${npc.alive ? '' : ' is-deceased'}${highlight ? ' tree-node--accent' : ''}`}
        data-npc={npc.id}
        onClick={() => setSelectedId(npc.id)}
      >
        <NpcAvatar npc={npc} roster={npcs} size="xs" decorative muted={!npc.alive} className="tree-node__avatar" />
        <strong className="tree-node__name">{npc.name}</strong>
        <span className="tree-node__meta">
          {npc.age}세 · {npcKindLabel(npc.kind)}
        </span>
        <span className="tree-node__meta">
          {npc.jobTitle}
          {npc.alive ? '' : ' · 별세'}
        </span>
        <span className="tree-node__tone">{rel}</span>
      </button>
    );
  };

  return (
    <>
      <section className="card" aria-labelledby="household-title">
        <div className="card__head">
          <h2 id="household-title">가족 구성</h2>
          <span className="card__meta">가구 재산은 내 재산과 분리</span>
        </div>
        <div className="wealth-grid">
          <div className="wealth-item">
            <span className="wealth-item__label">내 개인 재산</span>
            <strong className="wealth-item__value">{formatKoreanMoney(player.money + player.savings)}</strong>
            <span className="wealth-item__sub">현금 {formatKoreanMoney(player.money)} · 예금 {formatKoreanMoney(player.savings)}</span>
          </div>
          <div className="wealth-item wealth-item--household">
            <span className="wealth-item__label">부모님(가구) 재산</span>
            <strong className="wealth-item__value">{formatKoreanMoney(householdWealth(world))}</strong>
            <span className="wealth-item__sub">
              아버지 {formatKoreanMoney(parents.find((p) => p.gender === 'male')?.wealth ?? 0)} · 어머니 {formatKoreanMoney(parents.find((p) => p.gender === 'female')?.wealth ?? 0)}
            </span>
          </div>
        </div>
        <div className="family-summary-row">
          <span className="chip">부모 {parents.filter((p) => p.alive).length}명</span>
          <span className="chip">형제자매 {siblings.length}명</span>
          {lover ? <span className="chip">연인 {lover.name}</span> : null}
          {spouse ? <span className="chip">배우자 {spouse.name}</span> : null}
          <span className="chip">자녀 {children.length}명</span>
        </div>
      </section>

      <section className="card" aria-labelledby="tree-title">
        <div className="card__head">
          <h2 id="tree-title">가계도</h2>
          <span className="card__meta">눌러서 상세 보기</span>
        </div>
        <div className="family-tree">
          <div className="family-tree__row">
            {parents.map((npc) => familyCard(npc))}
            {parents.length === 0 ? <span className="muted-text">기록된 부모 정보가 없습니다</span> : null}
          </div>
          <div className="family-tree__link" aria-hidden="true" />
          <div className="family-tree__row">
            <div className="tree-node tree-node--player">
              <span className="tree-node__avatar tree-node__avatar--player" aria-hidden="true">
                {player.name.slice(0, 1)}
              </span>
              <strong className="tree-node__name">{player.name} (나)</strong>
              <span className="tree-node__meta">
                {getAge(player.birthDate, world.time)}세 · {getLifeStage(player.stage).label}
              </span>
              <span className="tree-node__tone">{player.education.current ? '학생' : careerSummary(world)}</span>
            </div>
            {siblings.map((npc) => familyCard(npc))}
          </div>
          {lover || spouse || children.length > 0 ? (
            <>
              <div className="family-tree__link" aria-hidden="true" />
              <div className="family-tree__row">
                {lover ? familyCard(lover) : null}
                {spouse ? familyCard(spouse) : null}
                {children.map((npc) => familyCard(npc))}
              </div>
            </>
          ) : null}
        </div>
      </section>

      {selected ? (
        <section className="card npc-detail" aria-labelledby="npc-detail-title">
          <div className="card__head">
            <h2 id="npc-detail-title">
              {selected.name} <span className="card__meta">· {npcKindLabel(selected.kind)}</span>
            </h2>
            <span className="tone-pill">{selected.alive ? selected.lifeStatus : '별세'}</span>
          </div>
          <div className="npc-detail__hero">
            <NpcAvatar npc={selected} roster={npcs} size="lg" decorative muted={!selected.alive} />
            <div className="npc-detail__hero-body">
              <strong>{selected.name}</strong>
              <span>
                {npcKindLabel(selected.kind)} · 만 {selected.age}세 · {selected.gender === 'male' ? '남' : '여'}
              </span>
              <span>
                {selected.jobTitle}
                {selected.company ? ` · ${selected.company}` : ''}
              </span>
            </div>
          </div>
          <dl className="detail-list">
            <div className="detail-list__row">
              <dt>나이 · 성별</dt>
              <dd>
                만 {selected.age}세 · {selected.gender === 'male' ? '남' : '여'}
              </dd>
            </div>
            <div className="detail-list__row">
              <dt>직업</dt>
              <dd>
                {selected.jobTitle}
                {selected.company ? ` · ${selected.company}` : ''}
              </dd>
            </div>
            <div className="detail-list__row">
              <dt>거주지</dt>
              <dd>{getRegion(selected.regionId).name}</dd>
            </div>
            <div className="detail-list__row">
              <dt>외모</dt>
              <dd>
                {selected.appearance.face}, {selected.appearance.hair}, {selected.appearance.style} <span className="muted-text">({selected.appearance.score}/100)</span>
              </dd>
            </div>
            <div className="detail-list__row">
              <dt>성격 · 특성</dt>
              <dd>
                <ChipRow labels={[...selected.personality, ...selected.traits]} />
              </dd>
            </div>
            <div className="detail-list__row">
              <dt>재산</dt>
              <dd>
                {formatKoreanMoney(selected.wealth)}
                {selected.kind === 'parent' ? <span className="muted-text"> (부모님 재산 · 내 재산과 분리)</span> : null}
              </dd>
            </div>
            <div className="detail-list__row">
              <dt>목표</dt>
              <dd>{selected.goals.join(', ') || '없음'}</dd>
            </div>
            <div className="detail-list__row">
              <dt>감정</dt>
              <dd>
                {selected.emotion.label} <span className="muted-text">({selected.emotion.mood}/100)</span>
              </dd>
            </div>
            <div className="detail-list__row">
              <dt>일정</dt>
              <dd>
                {selected.schedule.map((slot) => `${slot.startHour}~${slot.endHour}시 ${slot.activity}`).join(' / ')}
              </dd>
            </div>
            {selected.bio ? (
              <div className="detail-list__row">
                <dt>관계</dt>
                <dd>{selected.bio}</dd>
              </div>
            ) : null}
          </dl>
          <h3 className="sub-title">능력치</h3>
          <div className="npc-abilities">
            {NPC_ABILITY_LABELS.map(({ key, label }) => (
              <div key={key} className="npc-ability">
                <span>{label}</span>
                <strong>{Math.round(selected.abilities[key])}</strong>
              </div>
            ))}
          </div>
          {relation ? (
            <>
              <h3 className="sub-title">나와의 관계</h3>
              <div className="meter-list">
                <Meter label="신뢰" value={relation.trust} tone="indigo" />
                <Meter label="친밀감" value={relation.intimacy} tone="mint" />
                <Meter label="갈등" value={relation.conflict} tone="rose" />
              </div>
              {relation.memories.length > 0 ? (
                <ul className="memory-list">
                  {relation.memories.slice(0, 4).map((memory) => (
                    <li key={memory.id}>
                      <span>{memory.dateLabel}</span>
                      <p>{memory.text}</p>
                    </li>
                  ))}
                </ul>
              ) : null}
            </>
          ) : null}
          {selected.lifeLog.length > 0 ? (
            <>
              <h3 className="sub-title">최근 소식</h3>
              <ul className="memory-list">
                {selected.lifeLog.slice(0, 4).map((entry, index) => (
                  <li key={`${index}-${entry.dateLabel}`}>
                    <span>{entry.dateLabel}</span>
                    <p>{entry.text}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </section>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 학교 · 직업 탭                                                       */
/* ------------------------------------------------------------------ */

function SchoolCareerTab({ world }: { world: World }) {
  const { actions } = useGameState();
  const player = world.player;
  const age = getAge(player.birthDate, world.time);
  const school = player.education.current;
  const career = player.career;
  const actionsList = getActions(world);
  const examAction = actionsList.find((action) => action.id === 'exam');
  const entranceAction = actionsList.find((action) => action.id === 'entrance_exam');
  const subjects = jobsForRegion(world);
  const [showAllJobs, setShowAllJobs] = useState(false);
  useBackLayer(showAllJobs, () => setShowAllJobs(false));
  const jobList = showAllJobs ? JOBS : subjects;
  const partTimeActions = actionsList.filter((action) => action.id.startsWith('parttime_'));

  const handleResign = async () => {
    const ok = await actions.confirm({
      title: '퇴사할까요?',
      message: `${player.career.company ?? ''} ${player.career.jobTitle ?? ''} 직장을 그만둡니다. 다시 취업하려면 다른 직업에 지원해야 합니다.`,
      confirmLabel: '퇴사',
      cancelLabel: '취소',
      danger: true,
    });
    if (ok) actions.resignJob();
  };

  return (
    <>
      <section className="card" aria-labelledby="edu-title">
        <div className="card__head">
          <h2 id="edu-title">학교</h2>
          <span className="card__meta">{educationSummary(world)}</span>
        </div>
        {school ? (
          <>
            <div className="school-head">
              <strong>{school.name}</strong>
              <span>
                {SCHOOL_LEVEL_LABEL[school.level]} {school.grade}학년{school.major ? ` · ${school.major}` : ''}
              </span>
            </div>
            <div className="meter-list meter-list--two">
              <Meter label="출석률" value={school.attendance} tone="sky" compact />
              <Meter label="성적" value={school.grades} tone="indigo" compact />
              <Meter label="최근 시험" value={school.examScore} tone="amber" compact />
            </div>
            {school.level === 'university' && school.tuitionPerSemester ? (
              <p className="inline-note">학기 등록금 {formatKoreanMoney(school.tuitionPerSemester)} (3월·9월 자동 납부)</p>
            ) : null}
            {examAction ? (
              <button
                type="button"
                className="primary-button primary-button--full"
                disabled={!examAction.available}
                onClick={() => actions.performAction('exam')}
              >
                {examAction.label} ({examAction.available ? '90분' : examAction.reason})
              </button>
            ) : (
              <p className="inline-note">이번 학기 시험은 이미 봤습니다. 다음 학기에 다시 볼 수 있어요.</p>
            )}
          </>
        ) : (
          <p className="card__body">
            {age < 7 ? '아직 입학 전입니다. 만 7세가 되면 초등학교에 입학합니다.' : '현재 재학 중인 학교가 없습니다.'}
          </p>
        )}
        {entranceAction ? (
          <button type="button" className="primary-button primary-button--full" onClick={() => actions.performAction('entrance_exam')}>
            🎓 대학 입시 응시하기 (3시간)
          </button>
        ) : null}
        {player.education.history.length > 0 ? (
          <>
            <h3 className="sub-title">졸업 기록</h3>
            <ul className="history-list">
              {[...player.education.history].reverse().map((item, index) => (
                <li key={`${item.name}-${index}`}>
                  <strong>{item.name}</strong>
                  <span>
                    {SCHOOL_LEVEL_LABEL[item.level]} 졸업 · {item.graduatedDate} · 성적 {item.finalGrades}점
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>

      <section className="card" aria-labelledby="career-title">
        <div className="card__head">
          <h2 id="career-title">직업</h2>
          <span className="card__meta">{careerSummary(world)}</span>
        </div>
        {career.status === 'employed' ? (
          <>
            <div className="school-head">
              <strong>{career.company}</strong>
              <span>
                {career.jobTitle} · 입사 {career.experienceMonths}개월 차
              </span>
            </div>
            <dl className="detail-list">
              <div className="detail-list__row">
                <dt>월급 (세전)</dt>
                <dd>
                  {formatKoreanMoney(career.salaryMonthly)} <span className="muted-text">실수령 약 {formatKoreanMoney(netSalary(career.salaryMonthly).net)} (세금 3.3%)</span>
                </dd>
              </div>
              <div className="detail-list__row">
                <dt>근무 시간</dt>
                <dd>
                  {workHoursLabel(world)} · 이번 달 출근 {player.workDaysThisMonth}/{player.workDaysRequired}일
                </dd>
              </div>
              <div className="detail-list__row">
                <dt>업무 성과</dt>
                <dd>{career.performance}/100 (승진 심사: 성과 60 이상 + 근속)</dd>
              </div>
            </dl>
            <div className="meter-list">
              <Meter label="업무 성과" value={career.performance} tone="mint" />
            </div>
            {(() => {
              const job = JOBS.find((item) => item.id === career.jobId);
              const next = job?.levels[career.level + 1];
              return next ? (
                <p className="inline-note">
                  다음 승진: <strong>{next.title}</strong> — 근속 {next.monthsRequired}개월 필요 (현재 {career.experienceMonths}개월)
                </p>
              ) : (
                <p className="inline-note">최고 직급입니다.</p>
              );
            })()}
            <button type="button" className="secondary-button secondary-button--full" onClick={() => void handleResign()}>
              퇴사하기
            </button>
          </>
        ) : (
          <p className="card__body">
            {career.status === 'retired'
              ? '은퇴한 상태입니다. 여유로운 노후를 보내고 있어요.'
              : age < 19
                ? '만 19세 이상부터 정규직 취업이 가능합니다. 그 전에는 아르바이트로 경험과 용돈을 쌓을 수 있어요.'
                : '현재 무직입니다. 아래 채용 공고에 지원해 보세요. (지원 비용: 1시간)'}
          </p>
        )}
        {career.history.length > 0 ? (
          <>
            <h3 className="sub-title">경력 기록</h3>
            <ul className="history-list">
              {[...career.history].reverse().map((item, index) => (
                <li key={`${item.company}-${index}`}>
                  <strong>
                    {item.company} · {item.jobTitle}
                  </strong>
                  <span>
                    {item.period} · {item.reason}
                  </span>
                </li>
              ))}
            </ul>
          </>
        ) : null}
      </section>

      {career.status !== 'employed' && age >= 19 ? (
        <section className="card" aria-labelledby="jobs-title">
          <div className="card__head">
            <h2 id="jobs-title">채용 공고</h2>
            <button type="button" className="mini-button" onClick={() => setShowAllJobs((value) => !value)}>
              {showAllJobs ? '지역 공고만 보기' : '전국 공고 보기'}
            </button>
          </div>
          <p className="inline-note">
            현재 지역: {getRegion(player.regionId).shortName} · 취업 기회 {getRegion(player.regionId).jobOpportunity}/100 · 주요 산업 {getRegion(player.regionId).industries.join(', ')}
          </p>
          <ul className="job-list">
            {jobList.map((job) => {
              const check = jobRequirementCheck(world, job);
              return (
                <li key={job.id} className={`job-item${check.eligible ? '' : ' is-locked'}`}>
                  <div className="job-item__head">
                    <div>
                      <strong>{job.title}</strong>
                      <span className="job-item__meta">
                        {job.category} · 월 {formatKoreanMoney(job.salaryMonthly)} · {job.workStart}~{job.workEnd}시
                      </span>
                    </div>
                    <button
                      type="button"
                      className="mini-button mini-button--primary"
                      data-job-apply={job.id}
                      disabled={!check.eligible || (player.lastJobApplyDay !== null && gameDayIndex(world.time) - player.lastJobApplyDay < 2)}
                      onClick={() => actions.applyForJob(job.id)}
                    >
                      지원
                    </button>
                  </div>
                  <p className="job-item__desc">{job.description}</p>
                  <p className="job-item__req">
                    {check.eligible ? '✅ 지원 가능' : `🔒 ${check.reasons.join(' · ')}`}
                  </p>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      <section className="card" aria-labelledby="cert-title">
        <div className="card__head">
          <h2 id="cert-title">자격증</h2>
          <span className="card__meta">{career.certifications.length}개 보유</span>
        </div>
        <ul className="job-list">
          {CERTIFICATIONS.map((cert) => {
            const owned = career.certifications.includes(cert.id);
            const abilityValue = player.abilities[cert.ability as keyof typeof player.abilities] ?? 0;
            const eligible = !owned && age >= cert.minAge && abilityValue >= cert.requirement && player.money + player.savings >= cert.cost;
            return (
              <li key={cert.id} className={`job-item${owned ? ' is-owned' : ''}`}>
                <div className="job-item__head">
                  <div>
                    <strong>{cert.label}</strong>
                    <span className="job-item__meta">
                      응시료 {formatKoreanMoney(cert.cost)} · {Math.round(cert.minutes / 60)}시간 · 만 {cert.minAge}세+ ·{' '}
                      {cert.requirement} 이상 필요
                    </span>
                  </div>
                  {owned ? (
                    <span className="tone-pill">보유</span>
                  ) : (
                    <button
                      type="button"
                      className="mini-button mini-button--primary"
                      disabled={!eligible}
                      onClick={() => actions.takeCertification(cert.id)}
                    >
                      취득
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {partTimeActions.length > 0 ? (
        <section className="card" aria-labelledby="parttime-title">
          <div className="card__head">
            <h2 id="parttime-title">아르바이트</h2>
            <span className="card__meta">16세 이상</span>
          </div>
          <ul className="job-list">
            {partTimeActions.map((action) => (
              <li key={action.id} className={`job-item${action.available ? '' : ' is-locked'}`}>
                <div className="job-item__head">
                  <div>
                    <strong>
                      {action.icon} {action.label}
                    </strong>
                    <span className="job-item__meta">
                      {Math.round(action.minutes / 60)}시간 · {action.description}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="mini-button mini-button--primary"
                    disabled={!action.available}
                    onClick={() => actions.performAction(action.id)}
                  >
                    하기
                  </button>
                </div>
                {!action.available ? <p className="job-item__req">🔒 {action.reason}</p> : null}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 경제 탭                                                             */
/* ------------------------------------------------------------------ */

type BankDialog = null | { kind: 'deposit' | 'withdraw' | 'loan' | 'repay'; loanId?: string };

function EconomyTab({ world }: { world: World }) {
  const { actions } = useGameState();
  const player = world.player;
  const [dialog, setDialog] = useState<BankDialog>(null);
  useBackLayer(dialog !== null, () => setDialog(null));
  const age = getAge(player.birthDate, world.time);
  const cost = monthlyLivingCost(world);
  const debt = player.loans.reduce((sum, loan) => sum + loan.balance, 0);
  const netWorth = player.money + player.savings + player.assets.homeValue + (player.assets.car?.value ?? 0) - debt;
  const region = getRegion(player.regionId);
  const pickupRegion = player.regionId as RegionId;
  const depositNeed = Math.round(region.housePrice * 0.1 / 100_000) * 100_000;
  const moneyTimeline = world.timeline.filter((item) => item.category === 'money').slice(-14).reverse();

  const openRepay = (loanId: string) => setDialog({ kind: 'repay', loanId });

  const handleRent = async () => {
    const ok = await actions.confirm({
      title: `${region.shortName}에서 독립할까요?`,
      message: `보증금 ${formatKoreanMoney(depositNeed)} · 월세 ${formatKoreanMoney(region.rentMonthly)}. 계약하면 보증금이 즉시 차감되고 매월 월세와 생활비가 나갑니다.`,
      confirmLabel: '월세 계약',
      cancelLabel: '취소',
    });
    if (ok) actions.rentHome(pickupRegion);
  };
  const handleBuyHome = async () => {
    const ok = await actions.confirm({
      title: `${region.shortName}에 내 집을 살까요?`,
      message: `매매가 ${formatKoreanMoney(region.housePrice)}. 현재 가진 돈 ${formatKoreanMoney(player.money + player.savings)}으로 구매 가능 여부가 결정됩니다.`,
      confirmLabel: '집 구매',
      cancelLabel: '취소',
    });
    if (ok) actions.buyHome();
  };

  return (
    <>
      <section className="card" aria-labelledby="finance-title">
        <div className="card__head">
          <h2 id="finance-title">내 재산</h2>
          <span className="card__meta">부모 재산과 분리</span>
        </div>
        <div className="finance-grid">
          <div className="finance-cell finance-cell--primary">
            <span>현금</span>
            <strong>{formatKoreanMoney(player.money)}</strong>
          </div>
          <div className="finance-cell">
            <span>예금 (연 3.0%)</span>
            <strong>{formatKoreanMoney(player.savings)}</strong>
          </div>
          <div className="finance-cell">
            <span>빚 (대출)</span>
            <strong>{formatKoreanMoney(debt)}</strong>
          </div>
          <div className="finance-cell">
            <span>자산 (집·차)</span>
            <strong>{formatKoreanMoney(player.assets.homeValue + (player.assets.car?.value ?? 0))}</strong>
          </div>
          <div className="finance-cell finance-cell--wide">
            <span>순자산</span>
            <strong>{formatKoreanMoney(netWorth)}</strong>
          </div>
        </div>
        <p className="inline-note">
          🏠 부모님(가구) 재산: {formatKoreanMoney(householdWealth(world))} — 내 돈과 따로 관리됩니다.
        </p>
      </section>

      <section className="card" aria-labelledby="bank-title">
        <div className="card__head">
          <h2 id="bank-title">은행 · 저축 · 대출</h2>
          <span className="card__meta">대출 한도 {formatKoreanMoney(loanLimit(world))}</span>
        </div>
        <div className="button-grid-2">
          <button type="button" className="secondary-button" data-bank="deposit" onClick={() => setDialog({ kind: 'deposit' })}>
            💰 예금 넣기
          </button>
          <button type="button" className="secondary-button" data-bank="withdraw" onClick={() => setDialog({ kind: 'withdraw' })}>
            🏧 예금 출금
          </button>
          <button type="button" className="secondary-button" data-bank="loan" onClick={() => setDialog({ kind: 'loan' })}>
            📄 대출 받기
          </button>
          <button
            type="button"
            className="secondary-button"
            disabled={player.loans.length === 0}
            onClick={() => openRepay(player.loans[0]?.id ?? '')}
          >
            ✅ 대출 상환
          </button>
        </div>
        {player.loans.length > 0 ? (
          <ul className="loan-list">
            {player.loans.map((loan) => (
              <li key={loan.id} className="loan-item">
                <div>
                  <strong>
                    {loan.name} · 잔액 {formatKoreanMoney(loan.balance)}
                  </strong>
                  <span>
                    연 {(loan.annualRate * 100).toFixed(1)}% · 월 상환 {formatKoreanMoney(loan.monthlyPayment)} · {loan.startedDate} 시작
                  </span>
                </div>
                <button type="button" className="mini-button mini-button--primary" onClick={() => openRepay(loan.id)}>
                  상환
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="inline-note">현재 대출이 없습니다.</p>
        )}
        <p className="card__foot">예금 이자는 매월 1일, 대출 원리금은 매월 1일 자동 상환됩니다.</p>
      </section>

      <section className="card" aria-labelledby="living-title">
        <div className="card__head">
          <h2 id="living-title">주거 · 생활비</h2>
          <span className="card__meta">{getPlace(player.placeId).name}</span>
        </div>
        <dl className="detail-list">
          <div className="detail-list__row">
            <dt>현재 집</dt>
            <dd>
              {player.housing.name} · {getRegion(player.housing.regionId).name}
              {player.housing.type === 'rent' ? ` (보증금 ${formatKoreanMoney(player.housing.deposit)} / 월세 ${formatKoreanMoney(player.housing.monthlyRent)})` : ''}
            </dd>
          </div>
          <div className="detail-list__row">
            <dt>월 생활비</dt>
            <dd>{formatKoreanMoney(cost.total)}</dd>
          </div>
        </dl>
        <ul className="breakdown-list">
          {cost.breakdown.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <div className="button-grid-2">
          {player.housing.type === 'with_parents' ? (
            <button type="button" className="secondary-button" disabled={age < 19} onClick={() => void handleRent()}>
              🏠 {region.shortName} 독립 (월세)
            </button>
          ) : null}
          {player.housing.type !== 'own' ? (
            <button type="button" className="secondary-button" disabled={age < 19} onClick={() => void handleBuyHome()}>
              🔑 내 집 마련 ({formatKoreanMoney(region.housePrice)})
            </button>
          ) : null}
          {player.housing.type === 'rent' ? (
            <button type="button" className="secondary-button" onClick={() => actions.moveBackHome()}>
              ↩️ 부모님 집으로
            </button>
          ) : null}
        </div>
        {age < 19 ? <p className="inline-note">독립과 주택 구매는 만 19세부터 가능합니다.</p> : null}
      </section>

      <section className="card" aria-labelledby="car-title">
        <div className="card__head">
          <h2 id="car-title">자동차</h2>
          <span className="card__meta">{player.assets.car ? `보유: ${player.assets.car.name}` : '미보유'}</span>
        </div>
        {player.assets.car ? (
          <p className="card__body">
            {player.assets.car.name} · 구매일 {player.assets.car.purchasedDate} · 월 유지비 {formatKoreanMoney(player.assets.car.fuelPerMonth)}
          </p>
        ) : (
          <>
            <ul className="job-list">
              {CAR_MODELS.map((car) => (
                <li key={car.id} className="job-item">
                  <div className="job-item__head">
                    <div>
                      <strong>{car.name}</strong>
                      <span className="job-item__meta">
                        {formatKoreanMoney(car.price)} · 월 유지비 {formatKoreanMoney(car.fuelPerMonth)}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="mini-button mini-button--primary"
                      disabled={age < 19 || !player.career.certifications.includes('driver')}
                      onClick={() => actions.buyCar(car.id)}
                    >
                      구매
                    </button>
                  </div>
                  <p className="job-item__desc">{car.description}</p>
                </li>
              ))}
            </ul>
            {!player.career.certifications.includes('driver') ? (
              <p className="inline-note">🔒 운전면허가 필요합니다. (학교·직업 탭 → 자격증에서 취득)</p>
            ) : null}
          </>
        )}
      </section>

      <section className="card" aria-labelledby="money-log-title">
        <div className="card__head">
          <h2 id="money-log-title">최근 돈 기록</h2>
          <span className="card__meta">총 수입 {formatKoreanMoney(player.totalEarned)} · 총 지출 {formatKoreanMoney(player.totalSpent)}</span>
        </div>
        {moneyTimeline.length === 0 ? (
          <p className="muted-text">아직 돈 기록이 없습니다.</p>
        ) : (
          <ul className="money-log">
            {moneyTimeline.map((item) => (
              <li key={item.id}>
                <div>
                  <strong>{item.text}</strong>
                  <span>{item.dateLabel}</span>
                </div>
                {item.detail ? <em>{item.detail}</em> : null}
              </li>
            ))}
          </ul>
        )}
      </section>

      {dialog ? (
        <AmountModal
          title={
            dialog.kind === 'deposit'
              ? '예금 넣기'
              : dialog.kind === 'withdraw'
                ? '예금 출금'
                : dialog.kind === 'loan'
                  ? '대출 받기'
                  : '대출 상환'
          }
          note={
            dialog.kind === 'deposit'
              ? `현금 ${formatKoreanMoney(player.money)} · 연 3.0% 이자`
              : dialog.kind === 'withdraw'
                ? `예금 잔액 ${formatKoreanMoney(player.savings)}`
                : dialog.kind === 'loan'
                  ? `대출 한도 ${formatKoreanMoney(loanLimit(world))} · 연 5.5% · 36개월 상환`
                  : `현금 ${formatKoreanMoney(player.money)} + 예금 ${formatKoreanMoney(player.savings)}에서 상환`
          }
          presets={
            dialog.kind === 'deposit'
              ? [100_000, 500_000, 1_000_000, Math.max(0, Math.floor(player.money / 10_000) * 10_000)]
              : dialog.kind === 'withdraw'
                ? [100_000, 500_000, 1_000_000, Math.floor(player.savings / 10_000) * 10_000]
                : dialog.kind === 'loan'
                  ? [1_000_000, 3_000_000, 5_000_000, 10_000_000]
                  : [(() => { const loan = player.loans.find((l) => l.id === dialog.loanId); return loan ? Math.min(loan.balance, player.money + player.savings) : 0; })()]
          }
          max={
            dialog.kind === 'deposit'
              ? Math.max(0, player.money)
              : dialog.kind === 'withdraw'
                ? player.savings
                : dialog.kind === 'loan'
                  ? loanLimit(world)
                  : player.money + player.savings
          }
          confirmLabel="실행"
          onClose={() => setDialog(null)}
          onConfirm={(amount) => {
            setDialog(null);
            if (dialog.kind === 'deposit') actions.deposit(amount);
            else if (dialog.kind === 'withdraw') actions.withdraw(amount);
            else if (dialog.kind === 'loan') actions.takeLoan(amount);
            else if (dialog.loanId) actions.repayLoan(dialog.loanId, amount);
          }}
        />
      ) : null}
    </>
  );
}

function AmountModal({
  title,
  note,
  presets,
  max,
  confirmLabel,
  onClose,
  onConfirm,
}: {
  title: string;
  note: string;
  presets: number[];
  max: number;
  confirmLabel: string;
  onClose: () => void;
  onConfirm: (amount: number) => void;
}) {
  const [value, setValue] = useState('');
  const amount = Math.max(0, Math.floor(Number(value.replace(/[^0-9]/g, '')) || 0));
  const valid = amount > 0 && amount <= max;
  return (
    <div className="sheet-backdrop" role="presentation" onClick={onClose}>
      <div className="sheet-panel sheet-panel--compact" role="dialog" aria-modal="true" aria-label={title} onClick={(event) => event.stopPropagation()}>
        <div className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="sheet-close" onClick={onClose} aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="sheet-body">
          <p className="sheet-note">{note}</p>
          <input
            className="text-input"
            inputMode="numeric"
            placeholder="금액 입력 (예: 500000)"
            value={value}
            data-input="amount"
            onChange={(event) => setValue(event.target.value.replace(/[^0-9]/g, ''))}
          />
          <p className="field__hint">
            입력 금액: <strong>{formatKoreanMoney(amount)}</strong> {amount > max ? `· 최대 ${formatKoreanMoney(max)}` : ''}
          </p>
          <div className="preset-row">
            {presets
              .filter((preset) => preset > 0)
              .map((preset, index) => (
                <button key={`${preset}-${index}`} type="button" className="chip chip--button" onClick={() => setValue(String(preset))}>
                  {formatKoreanMoney(preset)}
                </button>
              ))}
          </div>
          <button
            type="button"
            className="primary-button primary-button--full"
            data-action="amount-confirm"
            disabled={!valid}
            onClick={() => onConfirm(amount)}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 기록 탭 (일정/달력 · 목표 · 타임라인 · 일기)                          */
/* ------------------------------------------------------------------ */

function RecordsTab({ world }: { world: World }) {
  const { actions } = useGameState();
  const [filter, setFilter] = useState('all');
  const [goalSelect, setGoalSelect] = useState('');
  const player = world.player;
  const schedule = getTodaySchedule(world);
  const currentFilter = TIMELINE_FILTERS.find((item) => item.id === filter) ?? TIMELINE_FILTERS[0];
  const timeline = [...world.timeline]
    .reverse()
    .filter((item) => !currentFilter.cats || currentFilter.cats.includes(item.category))
    .slice(0, 40);
  const availableGoals = GOAL_CATALOG.filter((goal) => !player.goals.some((mine) => mine.id === goal.id));

  // 달력: 이번 달
  const year = world.time.year;
  const month = world.time.month;
  const firstWeekday = weekdayIndex({ year, month, day: 1 });
  const totalDays = daysInMonth(year, month);
  const promiseDays = world.promises
    .filter((promise) => promise.status === 'accepted' && promise.date.year === year && promise.date.month === month)
    .map((promise) => promise.date.day);
  const birthdayDays = new Set<number>();
  if (player.birthDate.month === month) birthdayDays.add(player.birthDate.day);
  for (const npc of Object.values(world.npcs)) {
    if (npc.alive && ['parent', 'sibling', 'spouse', 'child'].includes(npc.kind) && npc.birthDate.month === month) birthdayDays.add(npc.birthDate.day);
  }
  const cells: (number | null)[] = [...Array<null>(firstWeekday).fill(null), ...Array.from({ length: totalDays }, (_, i) => i + 1)];

  return (
    <>
      <section className="card" aria-labelledby="schedule-title">
        <div className="card__head">
          <h2 id="schedule-title">오늘의 일정</h2>
          <span className="card__meta">{formatDateLabel(world.time, true)}</span>
        </div>
        {schedule.length === 0 ? (
          <p className="muted-text">오늘 예정된 일정이 없습니다. 자유롭게 하루를 보내세요.</p>
        ) : (
          <ul className="schedule-list">
            {schedule.map((item, index) => (
              <li key={`${item.time}-${index}`} className={`schedule-item schedule-item--${item.kind}`}>
                <span className="schedule-item__time">{item.time}</span>
                <span className="schedule-item__label">{item.label}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="card" aria-labelledby="calendar-title">
        <div className="card__head">
          <h2 id="calendar-title">달력</h2>
          <span className="card__meta">
            {year}년 {month}월
          </span>
        </div>
        <div className="calendar">
          {['일', '월', '화', '수', '목', '금', '토'].map((day) => (
            <span key={day} className="calendar__weekday">
              {day}
            </span>
          ))}
          {cells.map((day, index) => (
            <span
              key={`${index}-${day ?? 'x'}`}
              className={`calendar__day${day === world.time.day ? ' is-today' : ''}${day && promiseDays.includes(day) ? ' has-promise' : ''}${day && birthdayDays.has(day) ? ' has-birthday' : ''}`}
            >
              {day ?? ''}
            </span>
          ))}
        </div>
        <p className="card__foot">🔴 오늘 · 🟣 약속 · 🟡 가족 생일</p>
      </section>

      <section className="card" aria-labelledby="goals-title">
        <div className="card__head">
          <h2 id="goals-title">목표 · 꿈</h2>
          <span className="card__meta">
            {player.goals.filter((goal) => goal.done).length}/{player.goals.length} 달성
          </span>
        </div>
        {player.goals.length === 0 ? (
          <p className="muted-text">아직 정한 꿈이 없습니다. 아래에서 꿈을 골라 보세요.</p>
        ) : (
          <ul className="goal-list">
            {player.goals.map((goal) => (
              <li key={goal.id} className={`goal-item${goal.done ? ' is-done' : ''}`}>
                <span className="goal-item__check" aria-hidden="true">
                  {goal.done ? '✅' : '⬜'}
                </span>
                <div>
                  <strong>{goal.title}</strong>
                  <span>
                    {goal.description}
                    {goal.done && goal.completedDate ? ` · ${goal.completedDate} 달성` : ''}
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {availableGoals.length > 0 ? (
          <div className="goal-add-row">
            <select className="select-input" value={goalSelect} aria-label="추가할 꿈 선택" data-input="goal-select" onChange={(event) => setGoalSelect(event.target.value)}>
              <option value="">꿈 추가하기…</option>
              {availableGoals.map((goal) => (
                <option key={goal.id} value={goal.id}>
                  {goal.title}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="mini-button mini-button--primary"
              disabled={!goalSelect}
              onClick={() => {
                if (!goalSelect) return;
                actions.addGoal(goalSelect);
                setGoalSelect('');
              }}
            >
              추가
            </button>
          </div>
        ) : null}
      </section>

      <section className="card" aria-labelledby="timeline-title">
        <div className="card__head">
          <h2 id="timeline-title">인생 타임라인</h2>
          <span className="card__meta">총 {world.timeline.length}개 기록</span>
        </div>
        <div className="filter-chips" role="group" aria-label="타임라인 필터">
          {TIMELINE_FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`chip chip--button${filter === item.id ? ' is-active' : ''}`}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <ol className="timeline">
          {timeline.map((item) => (
            <li key={item.id} className={`timeline__item timeline__item--${item.category}`}>
              <div className="timeline__head">
                <span className="timeline__date">{item.dateLabel}</span>
                <span className="timeline__cat">{timelineCatLabel(item.category)}</span>
              </div>
              <p className="timeline__text">{item.text}</p>
              {item.detail ? <p className="timeline__detail">{item.detail}</p> : null}
            </li>
          ))}
        </ol>
      </section>

      <section className="card" aria-labelledby="diary-title">
        <div className="card__head">
          <h2 id="diary-title">일기 · 기억</h2>
          <span className="card__meta">{world.diary.length}편</span>
        </div>
        <ul className="diary-list">
          {[...world.diary].reverse().slice(0, 15).map((entry) => (
            <li key={entry.id} className="diary-item">
              <div className="diary-item__head">
                <strong>{entry.title}</strong>
                <span>{entry.dateLabel}</span>
              </div>
              <p>{entry.text}</p>
              <em>{entry.mood}</em>
            </li>
          ))}
        </ul>
      </section>

      <section className="card" aria-labelledby="news-title">
        <div className="card__head">
          <h2 id="news-title">뉴스 · 사회</h2>
          <span className="card__meta">최신 {Math.min(8, world.news.length)}건</span>
        </div>
        <ul className="news-list">
          {world.news.slice(0, 8).map((item) => (
            <li key={item.id} className="news-item">
              <div className="news-item__head">
                <span className="chip">{item.category}</span>
                <span>{item.dateLabel}</span>
              </div>
              <strong>{item.title}</strong>
              <p>{item.body}</p>
            </li>
          ))}
        </ul>
      </section>

      <p className="app-footnote">기록은 자동 저장됩니다 · 마지막 저장 {world.updatedAt ? formatTime(new Date(world.updatedAt)) : '-'}</p>
      <p className="app-footnote">현재 장소: {getPlace(player.placeId).name} · 장소 이동은 지도 탭에서</p>
    </>
  );
}

function timelineCatLabel(cat: TimelineCategory): string {
  const map: Record<TimelineCategory, string> = {
    birth: '출생',
    family: '가족',
    ability: '성장',
    school: '학교',
    career: '직업',
    money: '경제',
    relation: '관계',
    event: '사건',
    travel: '여행',
    health: '건강',
    milestone: '마일스톤',
    ending: '마무리',
  };
  return map[cat];
}

