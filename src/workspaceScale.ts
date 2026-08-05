export const REFERENCE_WORKSPACE_WIDTH = 1920;
export const REFERENCE_WORKSPACE_HEIGHT = 1080;
export const DESKTOP_WORKSPACE_MIN_WIDTH = 901;

function isPositiveFinite(value: number) {
  return Number.isFinite(value) && value > 0;
}

export function isDesktopWorkspace(width: number) {
  return isPositiveFinite(width) && width >= DESKTOP_WORKSPACE_MIN_WIDTH;
}

export function calculateWorkspaceScale(width: number, height: number) {
  if (!isPositiveFinite(width) || !isPositiveFinite(height)) {
    return 1;
  }

  return Math.min(
    width / REFERENCE_WORKSPACE_WIDTH,
    height / REFERENCE_WORKSPACE_HEIGHT,
  );
}
