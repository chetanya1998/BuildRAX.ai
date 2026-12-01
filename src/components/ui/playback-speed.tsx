const speeds = [.75, 1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.75, 3, 3.25, 3.5];

export function PlaybackSpeed({ speed, onChange }: { speed: number; onChange: (speed: number) => void }) {
  return <select aria-label="Playback speed" className="playback-speed" value={speed} onChange={(event) => onChange(Number(event.target.value))}>
    {speeds.map((value) => <option key={value} value={value}>{value}×</option>)}
  </select>;
}
