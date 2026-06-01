import type { FrameData } from '@/widgets/simulation-canvas';

interface Props { frameData: FrameData | null; }

export default function TitleBadge({ frameData }: Props) {
  if (!frameData) return <div className="title-badge">로딩 중…</div>;
  const { utcStr, timeScale } = frameData;
  return (
    <div className="title-badge">
      {utcStr}&nbsp;&nbsp;·&nbsp;&nbsp;×{Math.round(timeScale)}
    </div>
  );
}
