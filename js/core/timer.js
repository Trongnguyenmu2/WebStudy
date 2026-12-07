export function createCountdownTimer(onTick, onTimeUp) {
  let timerId = null;
  let remainingSeconds = 0;

  function formatTime(totalSec) {
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  function stop() {
    if (timerId !== null) {
      clearInterval(timerId);
      timerId = null;
    }
  }

  function start(minutes) {
    stop();
    remainingSeconds = Math.max(1, Math.floor(minutes * 60));
    onTick(formatTime(remainingSeconds));

    timerId = setInterval(() => {
      remainingSeconds--;
      onTick(formatTime(remainingSeconds));

      if (remainingSeconds <= 0) {
        stop();
        onTimeUp();
      }
    }, 1000);
  }

  return { start, stop };
}