import {
  type CSSProperties,
  type PropsWithChildren,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  calculateZoomAwareWorkspaceLayout,
  CHARACTER_LAYOUT_RIGHT_INSET,
  CHARACTER_VISIBLE_LEFT_RATIO,
  isDesktopWorkspace,
  REFERENCE_WORKSPACE_HEIGHT,
  REFERENCE_WORKSPACE_WIDTH,
  type ZoomAwareWorkspaceLayout,
} from './workspaceScale';

type ViewportState = {
  width: number;
  height: number;
  devicePixelRatio: number;
};

export type WorkspaceFrameProps = PropsWithChildren<{
  characterSrc: string;
  characterAlt: string;
  characterVisibleLeftRatio?: number;
  characterScheduleOverlap?: number;
}>;

type WorkspaceStyle = CSSProperties & Record<
  | '--workspace-scale'
  | '--workspace-scaled-width'
  | '--workspace-scaled-height'
  | '--workspace-content-height'
  | '--workspace-character-width'
  | '--workspace-character-height'
  | '--workspace-viewport-width'
  | '--workspace-character-right',
  string
>;

const MOBILE_WORKSPACE_LAYOUT: ZoomAwareWorkspaceLayout = {
  scheduleScale: 1,
  scheduleWidth: REFERENCE_WORKSPACE_WIDTH,
  scheduleHeight: REFERENCE_WORKSPACE_HEIGHT,
  scheduleViewportWidth: REFERENCE_WORKSPACE_WIDTH,
  characterWidth: 0,
  characterHeight: 0,
  characterRightInset: CHARACTER_LAYOUT_RIGHT_INSET,
  relativeZoom: 1,
};

function getDevicePixelRatio() {
  return Number.isFinite(window.devicePixelRatio) && window.devicePixelRatio > 0
    ? window.devicePixelRatio
    : 1;
}

export function WorkspaceFrame({
  children,
  characterSrc,
  characterAlt,
  characterVisibleLeftRatio = CHARACTER_VISIBLE_LEFT_RATIO,
  characterScheduleOverlap = 0,
}: WorkspaceFrameProps): JSX.Element {
  const initialPixelRatio = useRef(getDevicePixelRatio()).current;
  const [viewport, setViewport] = useState<ViewportState>(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    devicePixelRatio: getDevicePixelRatio(),
  }));
  const [logicalContentHeight, setLogicalContentHeight] = useState(REFERENCE_WORKSPACE_HEIGHT);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => {
      setViewport({
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: getDevicePixelRatio(),
      });
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const contentCanvas = contentRef.current;
    if (!contentCanvas) return;

    const observer = new ResizeObserver(() => {
      setLogicalContentHeight(Math.max(REFERENCE_WORKSPACE_HEIGHT, contentCanvas.scrollHeight));
    });

    observer.observe(contentCanvas);
    return () => observer.disconnect();
  }, []);

  const desktop = isDesktopWorkspace(viewport.width);
  const layout = desktop
    ? calculateZoomAwareWorkspaceLayout(
        viewport.width,
        viewport.height,
        viewport.devicePixelRatio,
        initialPixelRatio,
        characterVisibleLeftRatio,
        characterScheduleOverlap,
      )
    : MOBILE_WORKSPACE_LAYOUT;
  const scaledContentHeight = logicalContentHeight * layout.scheduleScale;
  const workspaceStyle: WorkspaceStyle = {
    '--workspace-scale': `${layout.scheduleScale}`,
    '--workspace-scaled-width': `${layout.scheduleWidth}px`,
    '--workspace-scaled-height': `${layout.scheduleHeight}px`,
    '--workspace-content-height': `${scaledContentHeight}px`,
    '--workspace-character-width': `${layout.characterWidth}px`,
    '--workspace-character-height': `${layout.characterHeight}px`,
    '--workspace-viewport-width': `${layout.scheduleViewportWidth}px`,
    '--workspace-character-right': `${layout.characterRightInset}px`,
  };

  return (
    <div className="workspace-viewport" data-workspace-mode={desktop ? 'desktop' : 'mobile'} style={workspaceStyle}>
      <div className="workspace-size-reserver">
        <div className="workspace-scroll-content">
          <div ref={contentRef} className="workspace-content-canvas">
            {children}
          </div>
        </div>
      </div>
      <div className="workspace-character-frame" aria-hidden="true">
        <div className="workspace-character-canvas">
          <aside className="workspace-character">
            <img src={characterSrc} alt={characterAlt} />
          </aside>
        </div>
      </div>
    </div>
  );
}
