import { Component, type ReactNode } from 'react';

// The safety net: if a screen crashes (for example a broken file was brought in), this shows instead of a blank page.
// "Back to home" forgets the last open screen, so the app doesn't reopen straight into the same crash.
// Nothing is deleted: layouts, events and everything else stay on the iPad.
const LAST_SCREEN_KEYS = ['dodgy:track:screen', 'dodgy:sandbox:last'];

export class CrashScreen extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Dodgy screen crashed:', error);
  }

  private home = () => {
    for (const k of LAST_SCREEN_KEYS) localStorage.removeItem(k);
    sessionStorage.removeItem('dodgy:lastScreen');
    location.reload();
  };

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="crash-screen" role="alert">
        <h2>Something went wrong on this screen</h2>
        <p>Your layouts and other saved things are still on this iPad.</p>
        <div className="crash-buttons">
          <button className="btn primary" onClick={this.home}>Back to home</button>
          <button className="btn" onClick={() => location.reload()}>Try again</button>
        </div>
        <details>
          <summary>Details</summary>
          <pre>{String(this.state.error?.message ?? this.state.error)}</pre>
        </details>
      </div>
    );
  }
}
