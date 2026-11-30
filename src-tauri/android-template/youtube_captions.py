"""Fetch only public English YouTube subtitles for a validated video ID."""
import json
import re
from urllib.parse import parse_qs, urlsplit

from yt_dlp import YoutubeDL

MAX_BYTES = 8_000_000
ENGLISH = ('en', 'en-US', 'en-GB', 'en-orig', 'en-US-orig', 'en-GB-orig')
CAPTION_HOSTS = {'www.youtube.com', 'youtube.com', 'm.youtube.com'}


class Cancelled(Exception):
    pass


class RateLimited(Exception):
    pass


class Logger:
    def __init__(self, cancelled):
        self.cancelled = cancelled

    def debug(self, _):
        if self.cancelled.get():
            raise Cancelled()

    def warning(self, message):
        self.debug(message)
        if re.search(r'\b429\b|too many requests', message, re.IGNORECASE):
            raise RateLimited()

    error = warning


def caption_url(value, video_id):
    if not isinstance(value, str):
        return False
    url = urlsplit(value)
    params = parse_qs(url.query)
    return (
        url.scheme == 'https'
        and url.netloc in CAPTION_HOSTS
        and url.path == '/api/timedtext'
        and params.get('v') == [video_id]
        and 'tlang' not in params
        and all(lang.lower().startswith(('en-', 'en.')) or lang.lower() == 'en'
                for lang in params.get('lang', []))
        and bool(params.get('lang'))
    )


def fetch(video_id, runtime, proxy, cancelled):
    if not re.fullmatch(r'[A-Za-z0-9_-]{11}', video_id):
        return json.dumps({'error': 'material_web_invalid'})
    opts = {
        'logger': Logger(cancelled), 'quiet': True, 'no_warnings': False,
        'noplaylist': True, 'skip_download': True, 'ignore_no_formats_error': True,
        'cachedir': False, 'socket_timeout': 10, 'retries': 0,
        'extractor_retries': 0,
        'extractor_args': {'youtube': {'skip': ['translated_subs', 'hls', 'dash']}},
        'js_runtimes': {'quickjs': {'path': runtime}},
        'remote_components': set(),
    }
    if proxy:
        opts['proxy'] = proxy
    try:
        with YoutubeDL(opts) as loader:
            info = loader.extract_info(f'https://www.youtube.com/watch?v={video_id}', download=False)
            if not info or info.get('id') != video_id or not info.get('duration'):
                return json.dumps({'error': 'material_download_failed'})
            oversized = False
            for kind, group in (('manual', 'subtitles'), ('original', 'automatic_captions')):
                tracks = info.get(group) or {}
                for lang in ENGLISH:
                    for ext in ('srt', 'json3') if kind == 'manual' else ('json3',):
                        for track in tracks.get(lang, []):
                            url = track.get('url')
                            if track.get('ext') != ext or not caption_url(url, video_id):
                                continue
                            if cancelled.get():
                                raise Cancelled()
                            try:
                                with loader.urlopen(url) as response:
                                    content = response.read(MAX_BYTES + 1)
                            except Exception as error:
                                status = getattr(error, 'status', None)
                                if status == 429:
                                    raise RateLimited() from error
                                if status in (403, 404, 410):
                                    continue
                                raise
                            if len(content) > MAX_BYTES:
                                oversized = True
                                continue
                            if not content.strip():
                                continue
                            try:
                                content = content.decode('utf-8-sig')
                                valid = '-->' in content if ext == 'srt' else bool(json.loads(content).get('events'))
                            except (UnicodeError, ValueError, AttributeError):
                                continue
                            if valid:
                                return json.dumps({
                                    'title': (info.get('title') or video_id).strip()[:240] or video_id,
                                    'duration_ms': round(info['duration'] * 1000),
                                    'language': lang, 'kind': kind, 'format': ext, 'content': content,
                                }, ensure_ascii=False)
            code = 'material_too_large' if oversized else 'material_youtube_no_subtitles'
    except Cancelled:
        code = 'material_cancelled'
    except RateLimited:
        code = 'material_youtube_rate_limited'
    except Exception:
        code = 'material_download_failed'
    return json.dumps({'error': code})
