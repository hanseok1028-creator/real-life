import { useContext } from 'react';
import { GameStateContext } from '../state/GameStateContext';
import type { Gender, LifeStageId } from '../types/game';

import newbornMale from '../assets/avatars/newborn-male.webp';
import newbornFemale from '../assets/avatars/newborn-female.webp';
import infantMale from '../assets/avatars/infant-male.webp';
import infantFemale from '../assets/avatars/infant-female.webp';
import childMale from '../assets/avatars/child-male.webp';
import childFemale from '../assets/avatars/child-female.webp';
import teenMale from '../assets/avatars/teen-male.webp';
import teenFemale from '../assets/avatars/teen-female.webp';
import adultMale from '../assets/avatars/adult-male.webp';
import adultFemale from '../assets/avatars/adult-female.webp';
import middleMale from '../assets/avatars/middle-male.webp';
import middleFemale from '../assets/avatars/middle-female.webp';
import seniorMale from '../assets/avatars/senior-male.webp';
import seniorFemale from '../assets/avatars/senior-female.webp';

interface AvatarProps {
  className?: string;
  stage?: LifeStageId;
  gender?: Gender;
  mood?: number;
  /** 팔레트 시드 — 이전 SVG 아바타와의 호환용(현재 일러스트 세트는 단계·성별 고정) */
  seed?: number;
  /** 스트레스 수치(0~100) — 미지정 시 게임 상태의 플레이어 감정에서 읽는다 */
  stress?: number;
}

const STAGE_LABELS: Record<LifeStageId, string> = {
  newborn: '신생아',
  infant: '유아',
  child: '아동',
  teen: '청소년',
  adult: '성인',
  middle: '중년',
  senior: '노년',
};

/** 7단계 × 남/여 = 14명 한국 웹툰·일러스트 캐릭터 초상 (투명 WebP, 512×512) */
const AVATAR_SOURCES: Record<LifeStageId, Record<Gender, string>> = {
  newborn: { male: newbornMale, female: newbornFemale },
  infant: { male: infantMale, female: infantFemale },
  child: { male: childMale, female: childFemale },
  teen: { male: teenMale, female: teenFemale },
  adult: { male: adultMale, female: adultFemale },
  middle: { male: middleMale, female: middleFemale },
  senior: { male: seniorMale, female: seniorFemale },
};

/* ------------------------------------------------------------------ */
/* 표정                                                                */
/* ------------------------------------------------------------------ */

type Expression = 'joy' | 'happy' | 'calm' | 'tired' | 'sad' | 'stress' | 'angry';

function resolveExpression(mood: number, stress: number): Expression {
  // 게임의 기분 라벨 기준(moodLabel: 스트레스 75 이상 = 극도로 지침)과 맞춘다
  if (stress >= 75) return 'stress';
  if (mood <= 20 && stress >= 55) return 'angry';
  if (mood >= 80) return 'joy';
  if (mood >= 65) return 'happy';
  if (mood >= 45) return 'calm';
  if (mood >= 30) return 'tired';
  return 'sad';
}

const EXPR_LABELS: Record<Expression, string> = {
  joy: '매우 기쁨',
  happy: '기쁨',
  calm: '평온',
  tired: '피곤',
  sad: '슬픔',
  stress: '극도로 지침',
  angry: '화남',
};

/* ------------------------------------------------------------------ */
/* 감정 이펙트 (얼굴을 가리지 않는 코너·주변의 작은 표정 표식)          */
/* ------------------------------------------------------------------ */

/** 4각 반짝이 별 — 원점 중심, 크기 s */
function sparklePath(s: number) {
  return `M 0 ${-s} C ${s * 0.12} ${-s * 0.34} ${s * 0.34} ${-s * 0.12} ${s} 0 C ${s * 0.34} ${s * 0.12} ${s * 0.12} ${s * 0.34} 0 ${s} C ${-s * 0.12} ${s * 0.34} ${-s * 0.34} ${s * 0.12} ${-s} 0 C ${-s * 0.34} ${-s * 0.12} ${-s * 0.12} ${-s * 0.34} 0 ${-s} Z`;
}

const DROP_PATH =
  'M 0 -3.4 C 1.6 -1.2 2.7 0.1 2.7 1.3 A 2.7 2.7 0 1 1 -2.7 1.3 C -2.7 0.1 -1.6 -1.2 0 -3.4 Z';

function BadgeIcon({ expr }: { expr: Expression }) {
  switch (expr) {
    case 'joy':
      return (
        <g>
          <circle r="2.1" fill="#FFB82E" />
          <g stroke="#FFB82E" strokeWidth="1.15" strokeLinecap="round">
            <path d="M 0 -3.3 V -2.5" />
            <path d="M 0 2.5 V 3.3" />
            <path d="M -3.3 0 H -2.5" />
            <path d="M 2.5 0 H 3.3" />
            <path d="M -2.35 -2.35 L -1.78 -1.78" />
            <path d="M 2.35 -2.35 L 1.78 -1.78" />
            <path d="M -2.35 2.35 L -1.78 1.78" />
            <path d="M 2.35 2.35 L 1.78 1.78" />
          </g>
        </g>
      );
    case 'happy':
      return <path d={sparklePath(3.2)} fill="#F7B733" />;
    case 'tired':
      return (
        <path
          d="M 1.9 -2.7 A 3 3 0 1 0 1.9 2.7 A 2.35 2.35 0 1 1 1.9 -2.7 Z"
          fill="#7E8FAB"
          transform="rotate(-18)"
        />
      );
    case 'sad':
      return (
        <g fill="#6FB4F2">
          <path d={DROP_PATH} transform="scale(0.92)" />
          <ellipse cx="-0.8" cy="0.9" rx="0.55" ry="0.85" fill="#FFFFFF" opacity="0.65" transform="rotate(18 -0.8 0.9)" />
        </g>
      );
    case 'stress':
      return (
        <g>
          <path d={DROP_PATH} fill="#5AA6EE" transform="scale(0.96)" />
          <ellipse cx="-0.8" cy="0.8" rx="0.55" ry="0.85" fill="#FFFFFF" opacity="0.7" transform="rotate(18 -0.8 0.8)" />
        </g>
      );
    case 'angry':
      return (
        <g fill="none" stroke="#F06A6A" strokeWidth="1.35" strokeLinecap="round">
          <path d="M -3 -1.2 Q -0.9 -1.2 -0.9 -3" />
          <path d="M 3 -1.2 Q 0.9 -1.2 0.9 -3" />
          <path d="M -3 1.2 Q -0.9 1.2 -0.9 3" />
          <path d="M 3 1.2 Q 0.9 1.2 0.9 3" />
        </g>
      );
    default:
      return null;
  }
}

function MoodEffects({ expr }: { expr: Expression }) {
  if (expr === 'calm') return null;
  return (
    <svg className="avatar-webtoon__fx" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      {/* 상태 배지 — 좌상단 코너 */}
      <g transform="translate(10 10)">
        <circle className="avatar-fx__badge-bg" r="6.2" />
        <BadgeIcon expr={expr} />
      </g>

      {expr === 'joy' ? (
        <g>
          <g transform="translate(86 17)">
            <path className="avatar-fx__sparkle" style={{ animationDelay: '0s' }} d={sparklePath(4.2)} />
          </g>
          <g transform="translate(12 40)">
            <path className="avatar-fx__sparkle" style={{ animationDelay: '0.7s' }} d={sparklePath(2.8)} />
          </g>
          <g transform="translate(90 46)">
            <path className="avatar-fx__sparkle avatar-fx__sparkle--soft" style={{ animationDelay: '1.2s' }} d={sparklePath(2.2)} />
          </g>
          <g transform="translate(77 9)">
            <circle className="avatar-fx__dot" r="1" />
          </g>
          <g transform="translate(21 22)">
            <circle className="avatar-fx__dot" style={{ animationDelay: '0.5s' }} r="0.8" />
          </g>
        </g>
      ) : null}

      {expr === 'happy' ? (
        <g>
          <g transform="translate(86 18)">
            <path className="avatar-fx__sparkle" style={{ animationDelay: '0.1s' }} d={sparklePath(3.4)} />
          </g>
          <g transform="translate(13 36)">
            <path className="avatar-fx__sparkle avatar-fx__sparkle--soft" style={{ animationDelay: '0.9s' }} d={sparklePath(2.2)} />
          </g>
        </g>
      ) : null}

      {expr === 'tired' ? (
        <g className="avatar-fx__zzz-group" fill="#DCE7FB" stroke="#3B4B6B" strokeWidth="0.28" strokeLinejoin="round">
          <g transform="translate(86 30)">
            <text className="avatar-fx__zzz" style={{ animationDelay: '0s' }} fontSize="7.2" fontWeight="800" textAnchor="middle">
              z
            </text>
          </g>
          <g transform="translate(92 18)">
            <text className="avatar-fx__zzz" style={{ animationDelay: '0.9s' }} fontSize="10" fontWeight="800" textAnchor="middle">
              Z
            </text>
          </g>
        </g>
      ) : null}

      {expr === 'sad' ? (
        <g fill="#7BBDF5">
          <g transform="translate(66 46)">
            <g transform="scale(0.88)">
              <path className="avatar-fx__tear" style={{ animationDelay: '0s' }} d={DROP_PATH} />
            </g>
          </g>
          <g transform="translate(71 55)">
            <g transform="scale(0.62)">
              <path className="avatar-fx__tear" style={{ animationDelay: '0.9s' }} d={DROP_PATH} />
            </g>
          </g>
        </g>
      ) : null}

      {expr === 'stress' ? (
        <g>
          <g transform="translate(79 27)">
            <g transform="scale(1.15)">
              <path className="avatar-fx__sweat" style={{ animationDelay: '0s' }} d={DROP_PATH} />
            </g>
          </g>
          <g transform="translate(86 40)">
            <g transform="scale(0.82)">
              <path className="avatar-fx__sweat" style={{ animationDelay: '0.6s' }} d={DROP_PATH} />
            </g>
          </g>
          <g className="avatar-fx__huff" fill="none" stroke="#BFD8FF" strokeWidth="0.8" strokeLinecap="round">
            <path d="M 12 30 q 2 -2 4 0 t 4 0" />
            <path d="M 11 36 q 2 -2 4 0 t 4 0" />
          </g>
        </g>
      ) : null}

      {expr === 'angry' ? (
        <g>
          <g transform="translate(80 23)">
            <g className="avatar-fx__vein">
              <g fill="none" stroke="#F06A6A" strokeWidth="1.7" strokeLinecap="round">
                <path d="M -4.4 -1.7 Q -1.3 -1.7 -1.3 -4.4" />
                <path d="M 4.4 -1.7 Q 1.3 -1.7 1.3 -4.4" />
                <path d="M -4.4 1.7 Q -1.3 1.7 -1.3 4.4" />
                <path d="M 4.4 1.7 Q 1.3 1.7 1.3 4.4" />
              </g>
            </g>
          </g>
          <g className="avatar-fx__huff" fill="none" stroke="#FFC2B0" strokeWidth="0.8" strokeLinecap="round">
            <path d="M 12 30 q 2 -2 4 0 t 4 0" />
          </g>
        </g>
      ) : null}
    </svg>
  );
}

/* ------------------------------------------------------------------ */
/* 메인 아바타                                                         */
/* ------------------------------------------------------------------ */

/**
 * 플레이어 캐릭터 아바타 — 7개 인생 단계 × 남/여 한국 웹툰·일러스트 초상(투명 WebP).
 * 감정(mood)·스트레스에 따라 은은한 색감 조절과 작은 감정 이펙트만 더한다.
 */
export function Avatar({ className, stage = 'newborn', gender = 'male', mood = 65, stress }: AvatarProps) {
  const ctx = useContext(GameStateContext);
  const player = ctx?.state.world?.player;
  const resolvedStress = stress ?? player?.emotion.stress ?? 15;
  const expr = resolveExpression(mood, resolvedStress);
  const src = AVATAR_SOURCES[stage][gender];

  return (
    <span
      className={`avatar-webtoon avatar-webtoon--${expr}${className ? ` ${className}` : ''}`}
      data-stage={stage}
      data-gender={gender}
      data-expression={expr}
      role="img"
      aria-label={`${STAGE_LABELS[stage]} ${gender === 'female' ? '여성' : '남성'} 캐릭터 아바타 (${EXPR_LABELS[expr]})`}
    >
      <span className="avatar-webtoon__halo" aria-hidden="true" />
      <img className="avatar-webtoon__img" src={src} alt="" draggable={false} />
      <MoodEffects expr={expr} />
    </span>
  );
}
