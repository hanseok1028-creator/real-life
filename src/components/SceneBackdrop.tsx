import type { PlaceType, WeatherState } from '../types/game';

import homeBg from '../assets/places/home.webp';
import schoolBg from '../assets/places/school.webp';
import workBg from '../assets/places/work.webp';
import officeBg from '../assets/places/office.webp';
import hospitalBg from '../assets/places/hospital.webp';
import marketBg from '../assets/places/market.webp';
import parkBg from '../assets/places/park.webp';
import gymBg from '../assets/places/gym.webp';
import libraryBg from '../assets/places/library.webp';
import cafeBg from '../assets/places/cafe.webp';
import bankBg from '../assets/places/bank.webp';
import studioBg from '../assets/places/studio.webp';
import communityBg from '../assets/places/community.webp';

/**
 * 메인 화면 아바타 뒤에 깔리는 장소별 한국 웹툰 배경 일러스트.
 * 현재 장소(place)에 맞는 웹툰 배경을 꽉 채우고, 그 위에
 * 날씨(비·눈·구름·맑음)와 시간대(낮·저녁·밤), 다크 모드 틴트를 레이어로 얹는다.
 */

export type ScenePeriod = 'day' | 'dusk' | 'night';

/** 현재 시각(0~23)으로 낮/저녁/밤 구분 */
export function getScenePeriod(hour: number): ScenePeriod {
  if (hour >= 21 || hour < 5) return 'night';
  if (hour >= 17) return 'dusk';
  return 'day';
}

const PLACE_BACKDROPS: Record<PlaceType, string> = {
  home: homeBg,
  school: schoolBg,
  work: workBg,
  office: officeBg,
  hospital: hospitalBg,
  market: marketBg,
  park: parkBg,
  gym: gymBg,
  library: libraryBg,
  cafe: cafeBg,
  bank: bankBg,
  studio: studioBg,
  community: communityBg,
};

/* 빗줄기 — 위치·속도·시작 지연을 고정된 공식으로 흩어 애니메이션이 매번 같게 */
const RAIN_DROPS = Array.from({ length: 26 }, (_, index) => ({
  left: (index * 47 + 9) % 100,
  delay: -(((index * 17) % 30) / 30) * 1.05,
  duration: 0.72 + ((index * 7) % 5) * 0.08,
  opacity: 0.42 + ((index * 3) % 4) * 0.14,
}));

/* 눈송이 — 크기·낙하 속도·지연을 다르게 */
const SNOW_FLAKES = Array.from({ length: 24 }, (_, index) => ({
  left: (index * 41 + 5) % 100,
  size: 3 + ((index * 5) % 4),
  delay: -(((index * 23) % 60) / 60) * 8,
  duration: 5.4 + ((index * 7) % 5) * 0.9,
  opacity: 0.68 + ((index * 3) % 4) * 0.09,
}));

interface SceneBackdropProps {
  /** 현재 장소 */
  place: PlaceType;
  /** 오늘 날씨 아이콘 — 비·눈·구름·맑음 표현 */
  weather?: WeatherState['icon'];
  /** 현재 시각(0~23) — 저녁/밤 틴트 */
  hour?: number;
}

export function SceneBackdrop({ place, weather = 'sun', hour = 12 }: SceneBackdropProps) {
  const period = getScenePeriod(hour);
  const image = PLACE_BACKDROPS[place] ?? PLACE_BACKDROPS.home;

  return (
    <div
      className="scene-backdrop"
      data-place={place}
      data-weather={weather}
      data-period={period}
      aria-hidden="true"
    >
      <img className="scene-backdrop__img" src={image} alt="" draggable={false} />

      {weather === 'rain' ? (
        <div className="scene-backdrop__rain">
          {RAIN_DROPS.map((drop, index) => (
            <span
              key={index}
              className="scene-drop"
              style={{
                left: `${drop.left}%`,
                opacity: drop.opacity,
                animationDelay: `${drop.delay}s`,
                animationDuration: `${drop.duration}s`,
              }}
            />
          ))}
        </div>
      ) : null}

      {weather === 'snow' ? (
        <div className="scene-backdrop__snow">
          {SNOW_FLAKES.map((flake, index) => (
            <span
              key={index}
              className="scene-flake"
              style={{
                left: `${flake.left}%`,
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                opacity: flake.opacity,
                animationDelay: `${flake.delay}s`,
                animationDuration: `${flake.duration}s`,
              }}
            />
          ))}
        </div>
      ) : null}

      {weather === 'cloud' ? (
        <div className="scene-backdrop__clouds">
          <span />
          <span />
          <span />
        </div>
      ) : null}

      <span className="scene-backdrop__tint scene-backdrop__tint--weather" />
      <span className="scene-backdrop__tint scene-backdrop__tint--time" />
      <span className="scene-backdrop__tint scene-backdrop__tint--dark" />
    </div>
  );
}
