import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

export type IconName = 'home' | 'budget' | 'activity' | 'user' | 'search' | 'close' | 'check' | 'chevron' | 'back' | 'worth' | 'debt' | 'gear' | 'retire' | 'more' | 'review' | 'year' | 'goal' | 'calendar';

export function Icon({ name, size = 24, color = '#000', strokeWidth = 2 }: { name: IconName; size?: number; color?: string; strokeWidth?: number }) {
  const p = { stroke: color, strokeWidth, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {name === 'home' && (
        <>
          <Path d="M3.5 10.5 12 3.8l8.5 6.7V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-6v6H5A1.5 1.5 0 0 1 3.5 19z" {...p} />
        </>
      )}
      {name === 'budget' && (
        <>
          <Path d="M12 3a9 9 0 1 0 9 9h-9z" {...p} />
          <Path d="M15 3.5A9 9 0 0 1 20.5 9H15z" {...p} />
        </>
      )}
      {name === 'activity' && (
        <>
          <Rect x="4" y="3.5" width="16" height="17" rx="3" {...p} />
          <Path d="M8 9h8M8 13h8M8 17h5" {...p} />
        </>
      )}
      {name === 'user' && (
        <>
          <Circle cx="12" cy="8.5" r="4" {...p} />
          <Path d="M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" {...p} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx="11" cy="11" r="6.5" {...p} />
          <Path d="m16 16 4.5 4.5" {...p} />
        </>
      )}
      {name === 'close' && <Path d="M6 6l12 12M18 6 6 18" {...p} />}
      {name === 'check' && <Path d="m5 12.5 4.5 4.5L19 7.5" {...p} />}
      {name === 'chevron' && <Path d="m9 5 7 7-7 7" {...p} />}
      {name === 'worth' && (
        <>
          <Path d="M3.5 17.5 9 12l4 4 7.5-8" {...p} />
          <Path d="M15 8h5.5v5.5" {...p} />
        </>
      )}
      {name === 'debt' && (
        <>
          <Path d="M4 6.5h16M4 6.5v11a1.5 1.5 0 0 0 1.5 1.5h13a1.5 1.5 0 0 0 1.5-1.5v-11" {...p} />
          <Path d="M8.5 11.5 11 14l4.5-4.5" {...p} />
        </>
      )}
      {name === 'gear' && (
        <>
          <Path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z" {...p} />
          <Path
            d="M19.4 13.5a7.6 7.6 0 0 0 0-3l2-1.6-2-3.4-2.4 1a7.5 7.5 0 0 0-2.6-1.5L14 2.5h-4l-.4 2.5A7.5 7.5 0 0 0 7 6.5l-2.4-1-2 3.4 2 1.6a7.6 7.6 0 0 0 0 3l-2 1.6 2 3.4 2.4-1a7.5 7.5 0 0 0 2.6 1.5l.4 2.5h4l.4-2.5a7.5 7.5 0 0 0 2.6-1.5l2.4 1 2-3.4-2-1.6Z"
            {...p}
          />
        </>
      )}
      {name === 'retire' && (
        <>
          <Path d="M12 20.5V11" {...p} />
          <Path d="M12 11c-1.5-3.5-5-4.5-8-3.5 2 .5 4 1.8 5 3.5M12 11c1.5-3.5 5-4.5 8-3.5-2 .5-4 1.8-5 3.5M12 11c-.5-3-2.5-5.5-5.5-6.5M12 11c.5-3 2.5-5.5 5.5-6.5" {...p} />
          <Path d="M7 20.5h10" {...p} />
        </>
      )}
      {name === 'review' && (
        <>
          <Path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V7A1.5 1.5 0 0 1 5 5.5ZM3.5 10h17M8 3.5v4M16 3.5v4" {...p} />
          <Path d="m8.5 15 2.2 2 4.8-4.5" {...p} />
        </>
      )}
      {name === 'calendar' && (
        <>
          <Path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v12a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V7A1.5 1.5 0 0 1 5 5.5ZM3.5 10h17M8 3.5v4M16 3.5v4" {...p} />
          <Circle cx={8.5} cy={14} r={1.1} fill={color} />
          <Circle cx={12} cy={14} r={1.1} fill={color} />
          <Circle cx={15.5} cy={14} r={1.1} fill={color} />
          <Circle cx={8.5} cy={17.3} r={1.1} fill={color} />
        </>
      )}
      {name === 'year' && (
        <>
          <Path d="M4 20.5h16" {...p} />
          <Path d="M6.5 17V12M10.5 17V7.5M14.5 17v-6M18.5 17V4.5" {...p} />
        </>
      )}
      {name === 'goal' && (
        <>
          <Circle cx={12} cy={12} r={8.5} {...p} />
          <Circle cx={12} cy={12} r={4.5} {...p} />
          <Circle cx={12} cy={12} r={1} {...p} />
        </>
      )}
      {name === 'more' && (
        <>
          <Path d="M4.5 7h15M4.5 12h15M4.5 17h15" {...p} />
        </>
      )}
      {name === 'back' && <Path d="M15 5 8 12l7 7" {...p} />}
    </Svg>
  );
}
