import {fallbackDownloadTags, resolveDownloads} from '../../scripts/release-downloads.mjs';

const configured = process.env.LEXICUE_PUBLIC_DOWNLOADS;
export const downloads = resolveDownloads(configured ? JSON.parse(configured) : fallbackDownloadTags);
