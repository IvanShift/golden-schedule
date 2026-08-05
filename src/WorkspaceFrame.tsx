import {
  type CSSProperties,
  type PropsWithChildren,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  calculateWorkspaceScale,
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
  '--workspace-scale' | '--workspace-scaled-width' | '--workspace-scaled-height' | '--workspace-content-height',
  string
>;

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
  const scale = desktop ? calculateWorkspaceScale(viewport.width, viewport.height) : 1;
  const scaledWidth = REFERENCE_WORKSPACE_WIDTH * scale;
  const scaledHeight = REFERENCE_WORKSPACE_HEIGHT * scale;
  const scaledContentHeight = logicalContentHeight * scale;
  const workspaceStyle: WorkspaceStyle = {
    '--workspace-scale': `${scale}`,
    '--workspace-scaled-width': `${scaledWidth}px`,
    '--workspace-scaled-height': `${scaledHeight}px`,
    '--workspace-content-height': `${scaledContentHeight}px`,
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
