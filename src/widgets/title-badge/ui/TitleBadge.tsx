import { useState } from 'react';
import type { FrameData } from '@/widgets/simulation-canvas';

interface Props {
  frameData: FrameData | null;
  onSetDate?: (date: Date) => void;
}

/** "YYYY-MM-DD HH:mm:ss UTC" → datetime-local 값 "YYYY-MM-DDTHH:mm" */
function utcStrToInputValue(utcStr: string): string {
  return utcStr.slice(0, 16).replace(' ', 'T');
}

export default function TitleBadge({ frameData, onSetDate }: Props) {
  const [editing, setEditing] = useState(false);
  const [value, setValue]     = useState('');

  if (!frameData) return <div className="title-badge">로딩 중…</div>;
  const { utcStr, timeScale } = frameData;

  const startEdit = () => {
    setValue(utcStrToInputValue(utcStr));
    setEditing(true);
  };

  const commit = () => {
    setEditing(false);
    if (!value) return;
    // datetime-local 값은 분 단위까지 — UTC로 해석
    const date = new Date(`${value.length === 16 ? `${value}:00` : value}Z`);
    if (!isNaN(date.getTime())) onSetDate?.(date);
  };

  return (
    <div className="title-badge">
      {editing ? (
        <input
          className="title-badge-input"
          type="datetime-local"
          value={value}
          autoFocus
          onChange={(e) => setValue(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter')  commit();
            if (e.key === 'Escape') setEditing(false);
          }}
        />
      ) : (
        <span
          className="title-badge-date"
          title="클릭해서 날짜·시간 변경 (UTC)"
          onClick={startEdit}
        >
          {utcStr}
        </span>
      )}
      &nbsp;&nbsp;·&nbsp;&nbsp;×{Math.round(timeScale)}
    </div>
  );
}
