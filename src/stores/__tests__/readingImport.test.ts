import { beforeEach, describe, expect, it, vi } from 'vitest';
const mocks = vi.hoisted(() => ({ invoke: vi.fn(), parse: vi.fn(), open: vi.fn(), read: vi.fn(), readClipboard: vi.fn(), translate: vi.fn(), changed: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({
    invoke: mocks.invoke,
    isTauri: () => true,
    Channel: class {
        onmessage: (message: unknown) => void;
        constructor(onmessage: (message: unknown) => void) { this.onmessage = onmessage; }
    },
}));
vi.mock('@tauri-apps/plugin-clipboard-manager', () => ({ readText: mocks.readClipboard }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: mocks.open }));
vi.mock('@tauri-apps/plugin-fs', () => ({ readFile: mocks.read }));
vi.mock('../../lib/materials', async original => ({ ...await original<object>(), parseSrtInWorker: mocks.parse }));
vi.mock('../../lib/importTranslation', () => ({ translateImportSegments: mocks.translate }));
vi.mock('../materialStore', () => ({ useMaterialStore: { getState: () => ({ changed: mocks.changed }) } }));
import { prepareImportQueue, commitImportQueue, useImportStore, type ImportItem } from '../importStore';
import { parseEnglishSrt } from '../../lib/englishSrt';
import { parseEnglishText } from '../../lib/englishText';
import {buildDocument} from '../../lib/documentCore';
import {plainDocument} from '../../lib/documentMarkup';
const srt = (text = 'We fly.') => `1\n00:00:01,000 --> 00:00:02,000\n${text}\n`;
const item = (id: string): ImportItem => ({ id, name: id + '.srt', stage: 'queued', read: async () => srt() });
const store = () => useImportStore.getState();
const receipt = { file_id: 1, outcome: 'created' as const, readable: true };
const update = (items: ImportItem[]) => (id: string, patch: Partial<ImportItem>) => Object.assign(items.find(item => item.id === id)!, patch);
function deferred<T>() { let resolve!: (value: T) => void; let reject!: (error: unknown) => void; const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; }
beforeEach(() => {
    store().hide(); vi.clearAllMocks();
    vi.stubGlobal('navigator', { userAgent: 'test' });
    mocks.parse.mockImplementation(async (text, _, name) => name?.endsWith('.txt') ? parseEnglishText(text) : parseEnglishSrt(text));
    mocks.translate.mockImplementation(async segments => ({ segments: segments.map((row: {zh_text: string|null; index: number}) => ({...row, zh_text: row.zh_text || `译文 ${row.index}`})), failed: false }));
    mocks.invoke.mockResolvedValue(receipt);
});

describe('preview and transaction boundaries', () => {
    it('previews YouTube from the Android system clipboard without staging desktop audio', async () => {
        vi.stubGlobal('navigator', { userAgent: 'Mozilla/5.0 (Linux; Android 13)' });
        const url = 'https://youtu.be/abcdefghijk';
        const source = { title: 'An English lesson', video_id: 'abcdefghijk', url, audio: null };
        const content = srt('Here is an English lesson.');
        mocks.readClipboard.mockResolvedValueOnce(url);
        mocks.invoke.mockResolvedValueOnce({ source, content });
        await store().fromClipboardLink();
        expect(mocks.invoke).toHaveBeenCalledExactlyOnceWith('fetch_import_youtube', expect.objectContaining({ url }));
        expect(store().items[0].draft).toMatchObject({ source, content });
        store().hide();
        expect(mocks.invoke).not.toHaveBeenCalledWith('discard_youtube_import_audio', expect.anything());
    });
    it('keeps subtitle provenance when translation fails and the user keeps English', async () => {
        const url = 'https://www.youtube.com/watch?v=abcdefghijk';
        const source = { title: 'A short English lesson', video_id: 'abcdefghijk', url };
        const content = srt('Here is a short English lesson.');
        mocks.invoke.mockResolvedValueOnce({ source, content });
        mocks.translate.mockImplementationOnce(async segments => ({ segments, failed: true }));
        await store().fromContent('youtube', url);
        const item = store().items[0];
        expect(item.error).toBe('translation_partial');
        await store().useEnglish(item.id);
        expect(store().items[0].draft).toMatchObject({ name: 'A short English lesson.srt', content, source });
        expect(mocks.invoke).toHaveBeenCalledTimes(1);
        await store().confirm();
        expect(mocks.invoke).toHaveBeenLastCalledWith('import_reading_material', {
            input: expect.objectContaining({ source, content }),
        });
    });
    it('prepares real bilingual content without writes and commits the exact frozen preview once', async () => {
        const read = vi.fn().mockResolvedValue(srt('We fly.\n我们飞翔。'));
        await store().start([{ name: 'flight.srt', read }]);
        expect(mocks.invoke).not.toHaveBeenCalled(); expect(store().phase).toBe('preview');
        const draft = store().items[0].draft!;
        expect(draft.segments[0]).toMatchObject({ en_text: 'We fly.', zh_text: '我们飞翔。' });
        expect(draft.wordCount).toBe(2); expect(Object.isFrozen(draft.segments[0])).toBe(true);
        read.mockResolvedValue(srt('Changed after preview.'));
        await Promise.all([store().confirm(), store().confirm()]);
        expect(read).toHaveBeenCalledTimes(1); expect(mocks.parse).toHaveBeenCalledTimes(1); expect(mocks.invoke).toHaveBeenCalledTimes(1);
        expect(mocks.invoke).toHaveBeenCalledWith('import_reading_material', { input: { operation_id: draft.operation_id, name: draft.name, content: draft.content, segments: draft.segments } });
    });
    it('isolates invalid files from valid drafts and duplicate receipts', async () => {
        const items = [item('good'), { ...item('bad'), read: async () => '' }, item('duplicate')];
        await prepareImportQueue(items, new AbortController().signal, update(items), mocks.parse);
        expect(items.map(item => item.stage)).toEqual(['ready', 'failed', 'ready']);
        const write = vi.fn(async input => ({ ...receipt, outcome: input.operation_id === 'duplicate' ? 'duplicate' as const : 'created' as const }));
        await commitImportQueue(items, new AbortController().signal, update(items), write);
        expect(items.map(item => item.stage)).toEqual(['created', 'failed', 'duplicate']); expect(write).toHaveBeenCalledTimes(2);
    });
    it('retains the file-type and 32 MiB guards before creating any draft', async () => {
        await store().start([{ name: 'notes.pdf', read: async () => srt() },
            { name: 'oversized.srt', read: async () => 'a'.repeat(32 * 1024 * 1024 + 1) }]);
        expect(store().items.map(item => item.error)).toEqual(['invalid_format', 'too_large']);
        expect(store().items.every(item => !item.draft)).toBe(true);
        await store().confirm(); expect(mocks.invoke).not.toHaveBeenCalled();
    });
    it('fully translates English TXT during preparation and keeps the original content', async () => {
        const text = 'She bought a book. She read it yesterday.';
        await store().start([{name: 'book.txt', read: async () => text}]);
        expect(store().items[0].draft?.segments.map(s => [s.en_text,s.zh_text])).toEqual([['She bought a book.','译文 0'],['She read it yesterday.','译文 1']]);
        expect(store().items[0].draft?.content).toBe(text);
        expect(mocks.translate).toHaveBeenCalledOnce();
        expect(mocks.invoke).not.toHaveBeenCalled();
    });
    it('retries only missing subtitle translations using retained sentences without downloading again', async () => {
        const read = vi.fn(async () => srt('One sentence. Another sentence.'));
        mocks.translate.mockImplementationOnce(async segments => ({segments: segments.map((s: {index:number}) => ({...s,zh_text:s.index===0?'第一句。':null})),failed:true}));
        await store().start([{name:'retry.srt',kind:'file',read}]);
        expect(store().items[0].fallbackSegments?.[0].zh_text).toBe('第一句。');
        expect(store().items[0].error).toBe('translation_partial');
        mocks.translate.mockImplementationOnce(async segments => ({segments: segments.map((s: {zh_text:string|null}) => ({...s,zh_text:s.zh_text??'另一句。'})),failed:false}));
        await store().retry();
        expect(read).toHaveBeenCalledTimes(1);expect(mocks.parse).toHaveBeenCalledTimes(1);
        expect(store().items[0].draft?.segments.map(s=>s.zh_text)).toEqual(['第一句。','另一句。']);
        expect(mocks.invoke).not.toHaveBeenCalled();
    });
    it('reuses extracted binary-document metadata and partial translations on retry and range selection', async () => {
        const extraction=await buildDocument(plainDocument('One sentence. Another sentence.'),'pdf','book.pdf','a'.repeat(64));
        const retained=extraction.segments.map((row,index)=>({...row,zh_text:index===0?'已有译文':null}));
        const retry:ImportItem={...item('binary-retry'),name:'book.pdf',kind:'file',preparedSegments:retained,extraction,read:async()=>extraction.content};
        await store().start([retry]);
        expect(store().items[0].stage).toBe('ready');expect(mocks.parse).not.toHaveBeenCalled();
        expect(store().items[0].draft?.segments.map(row=>row.zh_text)).toEqual(['已有译文','译文 1']);
        expect(store().items[0].extraction?.document.identity).toBe(extraction.document.identity);
        await store().selectRange(store().items[0].id,{kind:'all'});
        expect(store().items[0].draft?.segments.map(row=>row.zh_text)).toEqual(['已有译文','译文 1']);
        expect(mocks.translate).toHaveBeenCalledOnce();expect(mocks.invoke).not.toHaveBeenCalled();
    });
    it('continues with completed subtitle translations after failure and cancels a late translation on close', async () => {
        mocks.translate.mockImplementationOnce(async segments => ({segments,failed:true}));
        await store().start([{...item('fallback'),kind:'file'}]);
        await store().useEnglish(store().items[0].id);
        expect(store().items[0].draft).toBeDefined();expect(mocks.translate).toHaveBeenCalledTimes(1);
        const late = deferred<{segments: ReturnType<typeof parseEnglishSrt>; failed: boolean}>();
        mocks.translate.mockReturnValueOnce(late.promise);
        const pending = store().start([{...item('late'),kind:'file'}]);
        await vi.waitFor(()=>expect(store().items[0].stage).toBe('translating'));
        store().hide();await pending;late.resolve({segments:parseEnglishSrt(srt()),failed:false});await Promise.resolve();
        expect(store()).toMatchObject({open:false,items:[]});
    });
    it('closes a pending read immediately and ignores its late result after another source opens', async () => {
        const late = deferred<string>();
        const pending = store().start([{ name: 'old.srt', read: () => late.promise }]);
        store().hide(); await pending;
        expect(store()).toMatchObject({ open: false, running: false, items: [] });
        await store().start([{ name: 'new.srt', read: async () => srt('A new source.') }]);
        late.resolve(srt('Late source.')); await Promise.resolve();
        expect(store().items[0].name).toBe('new.srt'); expect(mocks.invoke).not.toHaveBeenCalled();
        store().hide(); expect(store().items).toEqual([]);
    });
    it('aborts a parser on close and ignores a stale parser that does not honor abort', async () => {
        const late = deferred<ReturnType<typeof parseEnglishSrt>>(); let signal!: AbortSignal;
        mocks.parse.mockImplementationOnce((_, next) => { signal = next; return late.promise; });
        const pending = store().start([item('parsing')]);
        await vi.waitFor(() => expect(mocks.parse).toHaveBeenCalled()); store().hide(); expect(signal.aborted).toBe(true);
        late.resolve(parseEnglishSrt(srt())); await pending;
        expect(store()).toMatchObject({ open: false, running: false, items: [] }); expect(mocks.invoke).not.toHaveBeenCalled();
    });
    it('keeps valid drafts when the picker is cancelled and ignores a closed picker result', async () => {
        await store().start([item('keep')]); const draft = store().items[0].draft;
        mocks.open.mockResolvedValueOnce(null); await store().choose(); expect(store().items[0].draft).toBe(draft);
        const late = deferred<string[]>(); mocks.open.mockReturnValueOnce(late.promise);
        const choosing = store().choose(); store().hide(); late.resolve(['/old.srt']); await choosing;
        expect(mocks.read).not.toHaveBeenCalled(); expect(store().open).toBe(false);
    });
    it('waits for a transaction on stop, survives background closing, and retries only remaining drafts', async () => {
        await store().start([item('one'), item('two')]);
        const pending = deferred<typeof receipt>(); mocks.invoke.mockReturnValueOnce(pending.promise);
        const committing = store().confirm(); store().hide();
        expect(store()).toMatchObject({ open: false, running: true, phase: 'committing' });
        store().cancel(); expect(store().items[0].stage).toBe('writing');
        pending.resolve(receipt); await committing;
        expect(store().items.map(item => item.stage)).toEqual(['created', 'cancelled']); expect(store().destination).toBeNull();
        store().show(); await store().retry();
        expect(store().items.map(item => item.stage)).toEqual(['created', 'created']); expect(mocks.parse).toHaveBeenCalledTimes(2);
    });
    it.each([1, 2])('keeps %i background write receipts without deferring a navigation until the next opening', async count => {
        await store().start(Array.from({length: count}, (_, i) => item(`background-${i}`)));
        const pending = deferred<typeof receipt>(); mocks.invoke.mockReturnValueOnce(pending.promise);
        const committing = store().confirm();
        store().hide();
        expect(store()).toMatchObject({open: false, running: true, phase: 'committing'});
        pending.resolve(receipt); await committing;
        expect(store()).toMatchObject({open: false, running: false, phase: 'result', destination: null});
        expect(store().items.map(row => row.stage)).toEqual(Array(count).fill('created'));
        expect(mocks.changed).toHaveBeenCalledTimes(count);
        store().show();
        expect(store()).toMatchObject({open: true, phase: 'result', destination: null});
    });
    it('reuses content and operation id after a lost receipt, including stop during the write', async () => {
        const read = vi.fn(async () => srt()); await store().start([{ name: 'stable.srt', read }]);
        mocks.invoke.mockImplementationOnce(async () => { store().cancel(); throw Error('lost receipt'); });
        await store().confirm(); expect(store().items[0].stage).toBe('failed');
        store().hide(); store().show(); await store().retry();
        expect(mocks.invoke.mock.calls[1]).toEqual(mocks.invoke.mock.calls[0]); expect(read).toHaveBeenCalledTimes(1);
        expect(store().items[0].stage).toBe('created');
    });
    it('does not let drops or source changes replace a committing batch', async () => {
        await store().start([item('locked')]); const pending = deferred<typeof receipt>(); mocks.invoke.mockReturnValueOnce(pending.promise);
        const committing = store().confirm(); await store().start([item('drop')]); await store().choose();
        expect(store().items[0].name).toBe('locked.srt'); pending.resolve(receipt); await committing;
    });
});
