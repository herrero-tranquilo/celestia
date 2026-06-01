export default function TitleBadge({ frameData }) {
  if (!frameData) return <div className="title-badge">로딩 중…</div>;
  const { utcStr, timeScale } = frameData;
  return (
    <div className="title-badge">
      {utcStr}&nbsp;&nbsp;·&nbsp;&nbsp;×{Math.round(timeScale)}
    </div>
  );
}
