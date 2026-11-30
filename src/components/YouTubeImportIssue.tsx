import type { RefObject } from 'react';
import { Captions, CircleAlert, Clock, Settings, WifiOff, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Overlay from './Overlay';
import { takeImportFocus } from './importFocus';

const icons = { setup: Settings, ffmpeg: Settings, noSubtitles: Captions, connection: WifiOff,
    timeout: Clock, rateLimit: Clock, tooLarge: Captions, invalidLink: CircleAlert, download: Captions };
export type YouTubeIssue = keyof typeof icons;

export default function YouTubeImportIssue({ issue, layer, panelRef, onClose, onRetry, onChangeLink, readingLink }: {
    issue: YouTubeIssue; layer: string; panelRef: RefObject<HTMLDivElement | null>;
    onClose: () => void; onRetry: () => void; onChangeLink: () => void; readingLink: boolean;
}) {
    const { t } = useTranslation();
    const Icon = icons[issue];
    const title = t(`materials.youtubeIssue.${issue}.title`);
    const body = t(`materials.youtubeIssue.${issue}.body`, { defaultValue: '' });
    const changeLink = issue === 'noSubtitles' || issue === 'tooLarge' || issue === 'invalidLink';
    const setup = issue === 'setup' || issue === 'ffmpeg';
    const windows = /Windows NT/i.test(navigator.userAgent);
    return <Overlay returnFocus={takeImportFocus} label={title} onClose={onClose} layerClassName={layer}
        className="lc-import-modal lc-youtube-issue" panelRef={panelRef}>
        <button className="ui-button ui-button--icon lc-import-close lc-youtube-close" aria-label={t('common.close')} onClick={onClose}>
            <X size={20} aria-hidden="true" />
        </button>
        <div className="lc-youtube-issue-body">
            <div className="lc-youtube-issue-icon" aria-hidden="true"><Icon size={22} /></div>
            <div role="alert">
                <h2>{title}</h2>
                {body && <p>{body}</p>}
            </div>
            {issue === 'setup' && <details className="lc-youtube-tools">
                <summary>{t('materials.youtubeIssue.tools')}</summary>
                <ul>
                    <li>yt-dlp</li>
                    <li>{t('materials.youtubeIssue.runtime')}</li>
                    {!windows && <li>FFmpeg</li>}
                </ul>
                {windows && <p>{t('materials.youtubeIssue.path')}</p>}
            </details>}
        </div>
        <footer className="lc-youtube-issue-actions">
            <button className="ui-button lc-import-primary" disabled={changeLink && readingLink}
                onClick={changeLink ? onChangeLink : onRetry}>
                {t(changeLink ? 'materials.youtubeIssue.changeLink' : setup ? 'materials.youtubeIssue.checkAgain' : 'common.retry')}
            </button>
        </footer>
    </Overlay>;
}
