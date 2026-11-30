import { useState, type RefObject } from 'react';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { openUrl } from '@tauri-apps/plugin-opener';
import { Captions, Check, CircleAlert, Clock, Copy, Settings, WifiOff, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import Overlay from './Overlay';
import { takeImportFocus } from './importFocus';

const icons = { setup: Settings, ffmpeg: Settings, noSubtitles: Captions, connection: WifiOff,
    timeout: Clock, rateLimit: Clock, tooLarge: Captions, invalidLink: CircleAlert, download: Captions };
export type YouTubeIssue = keyof typeof icons;

const installGuides = {
    mac: {
        setup: ['brew install yt-dlp ffmpeg deno'],
        ffmpeg: ['brew install ffmpeg'],
        help: 'https://docs.brew.sh/Installation',
    },
    windows: {
        setup: ['winget install -e --id yt-dlp.yt-dlp --source winget', 'winget install -e --id DenoLand.Deno --source winget'],
        ffmpeg: ['winget install -e --id Gyan.FFmpeg.Essentials --source winget'],
        help: 'https://learn.microsoft.com/windows/package-manager/winget/#install-winget',
    },
};

function YouTubeToolGuide({ issue }: { issue: 'setup' | 'ffmpeg' }) {
    const { t } = useTranslation();
    const [copied, setCopied] = useState<string>();
    const [feedback, setFeedback] = useState<'copied' | 'copyFailed' | 'helpFailed'>();
    const windows = /Windows NT/i.test(navigator.userAgent);
    const { [issue]: commands, help } = installGuides[windows ? 'windows' : 'mac'];
    const copy = async (command: string) => {
        try {
            await writeText(command);
            setCopied(command);
            setFeedback('copied');
        } catch {
            setCopied(undefined);
            setFeedback('copyFailed');
        }
    };
    return <details className="lc-youtube-tools">
        <summary>{t('materials.youtubeIssue.installGuide')}</summary>
        <p>{t(windows ? 'materials.youtubeIssue.installWindows' : 'materials.youtubeIssue.installMac')}</p>
        <ul className="lc-youtube-commands">
            {commands.map(command => <li key={command}>
                <code>{command}</code>
                <button type="button" className="ui-button ui-button--icon"
                    aria-label={t('materials.youtubeIssue.copyCommand', { command })} title={t('materials.youtubeIssue.copyLabel')}
                    onClick={() => void copy(command)}>
                    {copied === command ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                </button>
            </li>)}
        </ul>
        <div className="lc-youtube-tool-links">
            <a href={help} onClick={event => {
                event.preventDefault();
                void openUrl(help).catch(() => setFeedback('helpFailed'));
            }}>{t(windows ? 'materials.youtubeIssue.helpWindows' : 'materials.youtubeIssue.helpMac')}</a>
            <span role="status">{feedback && t(`materials.youtubeIssue.${feedback}`)}</span>
        </div>
        {windows && issue === 'setup' && <p>{t('materials.youtubeIssue.runtimeWindows')}</p>}
        <p>{t(windows ? 'materials.youtubeIssue.finishWindows' : 'materials.youtubeIssue.finishMac')}</p>
    </details>;
}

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
            {setup && <YouTubeToolGuide key={issue} issue={issue} />}
        </div>
        <footer className="lc-youtube-issue-actions">
            <button className="ui-button lc-import-primary" disabled={changeLink && readingLink}
                onClick={changeLink ? onChangeLink : onRetry}>
                {t(changeLink ? 'materials.youtubeIssue.changeLink' : setup ? 'materials.youtubeIssue.checkAgain' : 'common.retry')}
            </button>
        </footer>
    </Overlay>;
}
