import { useGameState } from '../state/useGameState';
import { householdWealth } from '../services/character';
import { formatDateLabel, formatTimeShort } from '../services/time';
import { formatKoreanMoney } from '../utils/format';
import { SunIcon } from './Icons';

function WeatherIcon({ icon }: { icon: 'sun' | 'cloud' | 'rain' | 'snow' }) {
  if (icon === 'sun') return <SunIcon size={16} />;
  if (icon === 'cloud') return <span aria-hidden="true">☁️</span>;
  if (icon === 'rain') return <span aria-hidden="true">🌧️</span>;
  return <span aria-hidden="true">❄️</span>;
}

/**
 * 메인 화면 상단: 게임 날짜 · 시간 · 날씨 · 현재 돈
 * - 날짜/시간/날씨는 모두 게임 세계의 같은 시간 체계에서 나온다.
 * - 현재 돈(플레이어 개인 재산)과 가구(부모) 재산을 분리해 표시한다.
 */
export function TopStatusBar() {
  const { state } = useGameState();
  const world = state.world;
  if (!world) return null;
  const player = world.player;
  const weather = world.weather;
  const parents = householdWealth(world);

  return (
    <header className="top-status">
      <div className="top-status__row">
        <div className="top-status__datetime">
          <span className="top-status__date">{formatDateLabel(world.time, true)}</span>
          <span className="top-status__time" aria-label="게임 시간">
            {formatTimeShort(world.time)}
          </span>
        </div>

        <div className="weather-chip" aria-label={`날씨: ${weather.season} ${weather.condition} ${weather.temperatureC}도`}>
          <WeatherIcon icon={weather.icon} />
          <span className="weather-chip__condition">{weather.condition}</span>
          <span className="weather-chip__temp">{weather.temperatureC}°</span>
          <span className="weather-chip__season">{weather.season}</span>
        </div>
      </div>

      <div className="money-row">
        <div className="money-tile money-tile--personal">
          <span className="money-tile__label">현재 돈 · 내 재산</span>
          <span className="money-tile__value">{formatKoreanMoney(player.money)}</span>
          <span className="money-tile__sub">
            예금 {formatKoreanMoney(player.savings)}
            {player.loans.length > 0 ? ` · 빚 ${formatKoreanMoney(player.loans.reduce((sum, loan) => sum + loan.balance, 0))}` : ''}
          </span>
        </div>
        <div className="money-tile money-tile--household">
          <span className="money-tile__label">부모님(가구) 재산</span>
          <span className="money-tile__value money-tile__value--sm">{formatKoreanMoney(parents)}</span>
          <span className="money-tile__sub">내 재산과 분리 관리</span>
        </div>
      </div>
    </header>
  );
}
