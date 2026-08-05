import {
  type CSSProperties,
  type PropsWithChildren,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  calculateDesktopWorkspaceLayout,
  type DesktopWorkspaceLayout,
  isDesktopWorkspace,
  REFERENCE_WORKSPACE_HEIGHT,
  REFERENCE_WORKSPACE_WIDTH,
} from './workspaceScale';

type ViewportState = {
  width: number;
  height: number;
};

export type WorkspaceFrameProps = PropsWithChildren<{
  characterSrc: string;
  characterAlt: string;
}>;

type WorkspaceStyle = CSSProperties & Record<
  | '--workspace-scale'
  | '--workspace-scaled-width'
  | '--workspace-scaled-height'
  | '--workspace-content-height'
  | '--workspace-character-width'
  | '--workspace-character-height',
  string
>;

const MOBILE_WORKSPACE_LAYOUT: DesktopWorkspaceLayout = {
  scheduleScale: 1,
  scheduleWidth: REFERENCE_WORKSPACE_WIDTH,
  scheduleHeight: REFERENCE_WORKSPACE_HEIGHT,
  characterWidth: 0,
  characterHeight: 0,
};

export function WorkspaceFrame({
  children,
  characterSrc,
  characterAlt,
}: WorkspaceFrameProps): JSX.Element {
  const [viewport, setViewport] = useState<ViewportState>(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
  }));
  const [logicalContentHeight, setLogicalContentHeight] = useState(REFERENCE_WORKSPACE_HEIGHT);
  const contentRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => {
      setViewport({ width: window.innerWidth, height: window.innerHeight });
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
    ? calculateDesktopWorkspaceLayout(viewport.width, viewport.height)
    : MOBILE_WORKSPACE_LAYOUT;
  const scaledContentHeight = logicalContentHeight * layout.scheduleScale;
  const workspaceStyle: WorkspaceStyle = {
    '--workspace-scale': `${layout.scheduleScale}`,
    '--workspace-scaled-width': `${layout.scheduleWidth}px`,
    '--workspace-scaled-height': `${layout.scheduleHeight}px`,
    '--workspace-content-height': `${scaledContentHeight}px`,
    '--workspace-character-width': `${layout.characterWidth}px`,
    '--workspace-character-height': `${layout.characterHeight}px`,
  };

  return (
    <div className="workspace-viewport" data-workspace-mode={desktop ? 'desktop' : 'mobile'} style={workspaceStyle}>
      <div className="workspace-size-reserver">
        <div ref={contentRef} className="workspace-content-canvas">
          {children}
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
