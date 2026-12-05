export async function presentStageModels(isReady: () => boolean, rendered: () => Promise<void>, show: () => void) {
  const deadline = performance.now() + 15000;
  while (!isReady()) {
    if (performance.now() >= deadline) throw new Error('植被材質未能完成繪製，保留目前版本');
    await rendered();
  }
  show();
  await rendered();
}
