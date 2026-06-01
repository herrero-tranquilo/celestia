export default function Legend() {
  return (
    <div className="legend">
      <div className="legend-item">
        <span className="legend-dot" style={{ background: '#00ff88' }} />
        실제 수신기
      </div>
      <div className="legend-item">
        <span className="legend-dot" style={{ background: '#ff3333' }} />
        삼변측량 추정
      </div>
      <div className="legend-item">
        <span className="legend-dot" style={{ background: '#ffee00', borderRadius: 0, width: 12, height: 2 }} />
        위치 오차
      </div>
    </div>
  );
}
