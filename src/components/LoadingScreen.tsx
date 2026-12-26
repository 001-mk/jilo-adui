
const LoadingScreen = ({ fullscreen = false }: { fullscreen?: boolean }) => (
  <div className={`loading-screen ${fullscreen ? "loading-screen--full" : ""}`} role="status" aria-label="Loading page"><span className="loading-orb" /><span>Preparing your workspace…</span></div>
);
export default LoadingScreen;
