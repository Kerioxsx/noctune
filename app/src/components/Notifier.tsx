import { useStore, type Alert } from '../store';
import { bridge } from '../lib/bridge';
import { playRelease } from '../engine/discover';
import { play } from '../engine/sound';

export const TIP_URL = 'https://cash.app/$SkyTGQ';

const dismiss = (id: string) => useStore.setState({ alerts: useStore.getState().alerts.filter((a) => a.id !== id) });

/** Pops up (with a chime) when an update is ready or a favourite artist releases something. */
export function Notifier({ onPlay }: { onPlay: (trackIds: string[]) => void }) {
  const alerts = useStore((s) => s.alerts);
  if (!alerts.length) return null;
  return (
    <div className="notifier" role="region" aria-label="Notifications">
      {alerts.slice(-3).map((a) => (
        <AlertCard key={a.id} a={a} onPlay={onPlay} />
      ))}
    </div>
  );
}

function AlertCard({ a, onPlay }: { a: Alert; onPlay: (ids: string[]) => void }) {
  const notify = useStore((s) => s.notify);
  const listen = async () => {
    if (!a.release) return;
    dismiss(a.id);
    try {
      const ids = await playRelease(a.release);
      if (ids.length) onPlay(ids);
      else notify('Could not load this release right now.', 'error');
    } catch (e) {
      notify((e as Error).message, 'error');
    }
  };
  return (
    <div className="alert ui-text" role="status" aria-live="polite">
      {a.kind === 'tip' ? <span className="art" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M5 8h11v6a5 5 0 0 1-5 5H10a5 5 0 0 1-5-5z" /><path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16" /><path d="M8.5 3.5c0 1 1 1.2 1 2.2M12 3.5c0 1 1 1.2 1 2.2" /></svg></span> : a.artwork ? <img src={a.artwork} alt="" width={52} height={52} /> : <span className="art" aria-hidden><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7"><path d="M12 4v11m0 0l-4-4m4 4l4-4M5 19h14" /></svg></span>}
      <div>
        <b>{a.title}</b>
        <p>{a.text}</p>
        <div className="row">
          {a.kind === 'update' ? (
            <button className="primary" onClick={() => { dismiss(a.id); void bridge.updates.download(); }}>Update</button>
          ) : a.kind === 'tip' ? (
            <button className="primary" onClick={() => { dismiss(a.id); void bridge.openExternal(TIP_URL); }}>Buy me a coffee</button>
          ) : (
            <button className="primary" onClick={() => void listen()}>Play</button>
          )}
          <button onClick={() => { play('back'); dismiss(a.id); }} aria-label={`Dismiss: ${a.title}`}>{a.kind === 'tip' ? 'No thanks' : 'Later'}</button>
        </div>
      </div>
    </div>
  );
}
