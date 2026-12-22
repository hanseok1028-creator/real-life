import { useEffect, useState } from 'react';
import { ScreenHeader } from '../components/ScreenHeader';
import { REGIONS, getRegion } from '../constants/regions';
import { getPlace } from '../constants/places';
import { getActions } from '../services/actions';
import { getAvailablePlaces, getTravelOptions, type TravelMode } from '../services/travel';
import { getAge } from '../services/time';
import { useGameState } from '../state/useGameState';
import { useBackLayer } from '../state/BackNavigation';
import type { PlaceType, RegionId, World } from '../types/game';
import { formatKoreanMoney } from '../utils/format';

function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes}분`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest > 0 ? `${hours}시간 ${rest}분` : `${hours}시간`;
}

export function MapScreen() {
  const { state, actions } = useGameState();
  const world = state.world;
  const [selectedRegionId, setSelectedRegionId] = useState<RegionId | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<PlaceType>(world?.player.placeId ?? 'home');
  const currentPlaceId = world?.player.placeId;
  useEffect(() => {
    if (currentPlaceId) setSelectedPlace(currentPlaceId);
  }, [currentPlaceId]);
  // 뒤로가기: 열린 지역 여행 패널을 먼저 닫는다
  useBackLayer(selectedRegionId !== null, () => setSelectedRegionId(null));
  if (!world) return null;
  const player = world.player;
  const current = getRegion(player.regionId);
  const selectedRegion = selectedRegionId ? getRegion(selectedRegionId) : null;
  const places = getAvailablePlaces(world);
  const allActions = getActions(world);
  const placeActions = allActions.filter((action) => action.place === selectedPlace);
  const age = getAge(player.birthDate, world.time);

  const regionBadge = (regionId: RegionId) => {
    if (regionId === player.regionId) return <span className="region-card__birth">현재</span>;
    if (world.unlockedRegionIds.includes(regionId)) return <span className="region-card__visited">방문</span>;
    return null;
  };

  return (
    <main className="screen sub-screen" aria-label="지도 화면">
      <ScreenHeader title="지도" subtitle={`${current.name} · 방문 지역 ${world.unlockedRegionIds.length}/17`} />

      <div className="screen-scroll">
        <section className="card region-panel" aria-labelledby="current-region-title">
          <div className="region-panel__head">
            <span className={`region-mark region-mark--${current.type}`} aria-hidden="true">
              {current.mark}
            </span>
            <div className="region-panel__titles">
              <h2 id="current-region-title">{current.name}</h2>
              <p>
                {current.typeLabel} · 현재 장소: {getPlace(player.placeId).name}
              </p>
            </div>
            <span className="birth-badge">{player.regionId === player.birthRegionId ? '출생지' : '거주 중'}</span>
          </div>
          <p className="region-panel__desc">{current.description}</p>
          <div className="region-panel__env">
            <span className="region-panel__env-label">주변 환경</span>
            <span className="region-panel__env-text">{current.environment}</span>
          </div>
          <div className="region-stats">
            <div>
              <span>물가 지수</span>
              <strong>{current.costIndex.toFixed(2)}</strong>
            </div>
            <div>
              <span>취업 기회</span>
              <strong>{current.jobOpportunity}/100</strong>
            </div>
            <div>
              <span>집값</span>
              <strong>{formatKoreanMoney(current.housePrice)}</strong>
            </div>
            <div>
              <span>월세</span>
              <strong>{formatKoreanMoney(current.rentMonthly)}</strong>
            </div>
          </div>
          <p className="inline-note">🏭 주요 산업: {current.industries.join(', ')}</p>
          <ul className="tag-list" aria-label="지역 특징">
            {current.tags.map((tag) => (
              <li key={tag} className="tag-list__item">
                {tag}
              </li>
            ))}
          </ul>
        </section>

        <section className="card" aria-labelledby="places-title">
          <div className="card__head">
            <h2 id="places-title">동네 장소</h2>
            <span className="card__meta">이동은 20분 소요</span>
          </div>
          <div className="place-grid" role="group" aria-label="이용 가능한 장소">
            {places.map((place) => {
              const isHere = player.placeId === place.id;
              const isSelected = selectedPlace === place.id;
              return (
                <button
                  key={place.id}
                  type="button"
                  className={`place-card${isHere ? ' is-here' : ''}${isSelected ? ' is-selected' : ''}`}
                  data-place={place.id}
                  onClick={() => {
                    setSelectedPlace(place.id);
                    if (!isHere) actions.moveToPlace(place.id);
                  }}
                >
                  <span className="place-card__icon" aria-hidden="true">
                    {place.icon}
                  </span>
                  <span className="place-card__name">{place.name}</span>
                  {isHere ? <span className="place-card__here">현재 위치</span> : null}
                </button>
              );
            })}
          </div>
          <div className="place-panel">
            <div className="place-panel__head">
              <strong>
                {getPlace(selectedPlace).icon} {getPlace(selectedPlace).name}
              </strong>
              <span>{getPlace(selectedPlace).description}</span>
            </div>
            {placeActions.length === 0 ? (
              <p className="muted-text">이 장소에서 할 수 있는 특별한 행동은 없습니다. 빠른 행동이나 다른 장소를 이용해 보세요.</p>
            ) : (
              <ul className="place-actions">
                {placeActions.map((action) => (
                  <li key={action.id}>
                    <button
                      type="button"
                      className={`place-action${action.available ? '' : ' is-disabled'}`}
                      disabled={!action.available}
                      data-place-action={action.id}
                      onClick={() => {
                        if (player.placeId === selectedPlace) actions.performAction(action.id);
                        else actions.moveAndAct(selectedPlace, action.id);
                      }}
                    >
                      <span className="place-action__icon" aria-hidden="true">
                        {action.icon}
                      </span>
                      <span className="place-action__body">
                        <strong>
                          {action.label} <em>{formatMinutes(action.minutes)}</em>
                        </strong>
                        <span>{action.available ? action.description : action.reason}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className="card" aria-labelledby="travel-title">
          <div className="card__head">
            <h2 id="travel-title">지역 이동 · 여행</h2>
            <span className="card__meta">시간과 비용이 소모됩니다</span>
          </div>
          <p className="card__foot card__foot--top">
            출생 지역에서 시작해 여행으로 다른 지역을 해금합니다. 처음 방문하는 지역은 지도에 기록되고, 지역마다 물가·취업 기회·집값이 다릅니다.
            {age < 19 ? ' 미성년자는 가족과 함께 여행하며 비용이 40% 할인됩니다.' : ''}
          </p>
          <div className="region-grid" role="group" aria-label="한국 주요 지역 목록">
            {REGIONS.map((region) => {
              const isSelected = selectedRegionId === region.id;
              return (
                <button
                  key={region.id}
                  type="button"
                  className={`region-card${isSelected ? ' is-selected' : ''}`}
                  aria-pressed={isSelected}
                  data-region-card={region.id}
                  onClick={() => setSelectedRegionId(region.id === selectedRegionId ? null : region.id)}
                >
                  <span className={`region-mark region-mark--${region.type}`} aria-hidden="true">
                    {region.mark}
                  </span>
                  <span className="region-card__name">{region.shortName}</span>
                  {regionBadge(region.id)}
                </button>
              );
            })}
          </div>

          {selectedRegion ? <TravelPanel world={world} regionId={selectedRegion.id} /> : null}
          {!selectedRegion ? <p className="card__foot">지역 카드를 누르면 설명과 이동 수단·요금이 나타납니다.</p> : null}
        </section>

        <section className="card" aria-labelledby="news-title">
          <div className="card__head">
            <h2 id="news-title">뉴스 · 사회</h2>
            <span className="card__meta">세상은 계속 흐릅니다</span>
          </div>
          <ul className="news-list">
            {world.news.slice(0, 5).map((item) => (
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
      </div>
    </main>
  );
}

function TravelPanel({ world, regionId }: { world: World; regionId: RegionId }) {
  const { actions } = useGameState();
  const player = world.player;
  const region = getRegion(regionId);
  const isHere = player.regionId === regionId;
  const isUnlocked = world.unlockedRegionIds.includes(regionId);
  const options = getTravelOptions(world, regionId);

  const travel = (mode: TravelMode) => {
    actions.travel(regionId, mode);
  };

  return (
    <div className="travel-panel" aria-live="polite">
      <div className="region-panel__head">
        <span className={`region-mark region-mark--${region.type}`} aria-hidden="true">
          {region.mark}
        </span>
        <div className="region-panel__titles">
          <h3>{region.name}</h3>
          <p>
            {region.typeLabel} · {isUnlocked ? '해금됨' : '미방문 지역'}
          </p>
        </div>
        {isHere ? <span className="birth-badge">현재 위치</span> : isUnlocked ? <span className="preview-region-badge">방문한 곳</span> : null}
      </div>
      <p className="region-panel__desc">{region.description}</p>
      <p className="region-panel__env">
        <span className="region-panel__env-label">주변 환경</span>
        <span className="region-panel__env-text">{region.environment}</span>
      </p>
      <p className="inline-note">
        물가 {region.costIndex.toFixed(2)} · 취업 기회 {region.jobOpportunity}/100 · 집값 {formatKoreanMoney(region.housePrice)} · 월세 {formatKoreanMoney(region.rentMonthly)} · 산업 {region.industries.join(', ')}
      </p>
      {isHere ? (
        <p className="inline-note">지금 이 지역에 있습니다. 다른 지역을 골라 이동하세요.</p>
      ) : (
        <ul className="travel-options">
          {options.map((option) => {
            const shortfall = player.money + player.savings < option.cost;
            return (
              <li key={option.mode} className="travel-option">
                <div className="travel-option__info">
                  <strong>
                    {option.mode === 'bus' ? '🚌' : option.mode === 'train' ? '🚆' : '✈️'} {option.label}
                  </strong>
                  <span>
                    {formatMinutes(option.minutes)} · {formatKoreanMoney(option.cost)}
                  </span>
                  <em>{option.available ? (shortfall ? '경비가 부족합니다' : option.description) : option.reason}</em>
                </div>
                <button
                  type="button"
                  className="mini-button mini-button--primary"
                  data-travel={option.mode}
                  disabled={!option.available || shortfall}
                  onClick={() => travel(option.mode)}
                >
                  이동
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
