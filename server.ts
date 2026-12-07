import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';
import type { SupabaseClient } from '@supabase/supabase-js';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

type TimerMode = 'sensory' | 'blind' | 'visible';

interface StoredEntry {
  id: string;
  nickname: string;
  mode: TimerMode;
  elapsedMs: number;
  displaySeconds: string;
  deviationMs: number;
  absDeviationMs: number;
  isExact777: boolean;
  isPerfectZeroMs: boolean;
  createdAt: string;
}

interface SupabaseRow {
  id: string;
  nickname: string;
  mode: TimerMode;
  elapsed_ms: number;
  display_seconds: string;
  deviation_ms: number;
  abs_deviation_ms: number;
  is_exact_777: boolean;
  is_perfect_zero_ms: boolean;
  created_at: string;
}

const TARGET_MS = 7770;
const MAX_STORED_ENTRIES = 500;
const TABLE_NAME = 'leaderboard_records';
const DATA_DIR = path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'leaderboard.json');

const VALID_MODES = new Set<string>(['sensory', 'blind', 'visible']);

function createSupabaseAdminClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.SUPABASE_ANON_KEY
  )?.trim();

  if (!url || !key) {
    return null;
  }

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

function mapSupabaseRow(row: SupabaseRow): StoredEntry {
  return {
    id: row.id,
    nickname: row.nickname,
    mode: row.mode,
    elapsedMs: row.elapsed_ms,
    displaySeconds: row.display_seconds,
    deviationMs: row.deviation_ms,
    absDeviationMs: row.abs_deviation_ms,
    isExact777: row.is_exact_777,
    isPerfectZeroMs: row.is_perfect_zero_ms,
    createdAt: row.created_at,
  };
}

let writeQueue: Promise<void> = Promise.resolve();

async function ensureDataFile(): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.writeFile(DATA_FILE, JSON.stringify([], null, 2), 'utf8');
  }
}

async function readLocalEntries(): Promise<StoredEntry[]> {
  await ensureDataFile();
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed as StoredEntry[];
  } catch {
    return [];
  }
}

function sortEntries(entries: StoredEntry[]): StoredEntry[] {
  return [...entries].sort((a, b) => {
    if (a.absDeviationMs !== b.absDeviationMs) {
      return a.absDeviationMs - b.absDeviationMs;
    }
    return new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
  });
}

async function persistLocalEntry(entry: StoredEntry): Promise<{
  saved: StoredEntry;
  rankInMode: number;
  rankOverall: number;
}> {
  let result = {
    saved: entry,
    rankInMode: 1,
    rankOverall: 1,
  };

  writeQueue = writeQueue.then(async () => {
    const current = await readLocalEntries();
    const updated = sortEntries([...current, entry]).slice(0, MAX_STORED_ENTRIES);
    const tmpFile = `${DATA_FILE}.${crypto.randomUUID()}.tmp`;
    await fs.writeFile(tmpFile, JSON.stringify(updated, null, 2), 'utf8');
    await fs.rename(tmpFile, DATA_FILE);

    const overallIdx = updated.findIndex((item) => item.id === entry.id);
    const modeList = updated.filter((item) => item.mode === entry.mode);
    const modeIdx = modeList.findIndex((item) => item.id === entry.id);

    result = {
      saved: entry,
      rankOverall: overallIdx >= 0 ? overallIdx + 1 : updated.length,
      rankInMode: modeIdx >= 0 ? modeIdx + 1 : modeList.length,
    };
  });

  await writeQueue;
  return result;
}

async function getLeaderboardFromSupabase(
  supabase: SupabaseClient,
  modeFilter: string,
  limit: number
) {
  let listQuery = supabase
    .from(TABLE_NAME)
    .select(
      'id, nickname, mode, elapsed_ms, display_seconds, deviation_ms, abs_deviation_ms, is_exact_777, is_perfect_zero_ms, created_at',
      { count: 'exact' }
    )
    .order('abs_deviation_ms', { ascending: true })
    .order('created_at', { ascending: true })
    .limit(limit);

  let exactCountQuery = supabase
    .from(TABLE_NAME)
    .select('id', { count: 'exact', head: true })
    .eq('is_exact_777', true);

  if (modeFilter !== 'all' && VALID_MODES.has(modeFilter)) {
    listQuery = listQuery.eq('mode', modeFilter);
    exactCountQuery = exactCountQuery.eq('mode', modeFilter);
  }

  const [listResult, exactResult] = await Promise.all([listQuery, exactCountQuery]);

  if (listResult.error) {
    throw listResult.error;
  }
  if (exactResult.error) {
    throw exactResult.error;
  }

  const rows = (listResult.data ?? []) as SupabaseRow[];
  const ranked = rows.map((row, index) => ({
    ...mapSupabaseRow(row),
    rank: index + 1,
  }));

  return {
    entries: ranked,
    stats: {
      totalSubmissions: listResult.count ?? ranked.length,
      exactHits: exactResult.count ?? 0,
      bestAbsDeviationMs: ranked.length > 0 ? ranked[0].absDeviationMs : null,
    },
  };
}

async function saveRecordToSupabase(
  supabase: SupabaseClient,
  payload: {
    nickname: string;
    mode: TimerMode;
    elapsedMs: number;
    displaySeconds: string;
    deviationMs: number;
    absDeviationMs: number;
    isExact777: boolean;
    isPerfectZeroMs: boolean;
  }
) {
  const { data, error } = await supabase
    .from(TABLE_NAME)
    .insert({
      nickname: payload.nickname,
      mode: payload.mode,
      elapsed_ms: payload.elapsedMs,
      display_seconds: payload.displaySeconds,
      deviation_ms: payload.deviationMs,
      abs_deviation_ms: payload.absDeviationMs,
      is_exact_777: payload.isExact777,
      is_perfect_zero_ms: payload.isPerfectZeroMs,
    })
    .select(
      'id, nickname, mode, elapsed_ms, display_seconds, deviation_ms, abs_deviation_ms, is_exact_777, is_perfect_zero_ms, created_at'
    )
    .single();

  if (error || !data) {
    throw error ?? new Error('Supabase insert returned no data');
  }

  const saved = mapSupabaseRow(data as SupabaseRow);

  let rankOverall = 1;
  let rankInMode = 1;

  try {
    const [overallBetter, overallTied, modeBetter, modeTied] = await Promise.all([
      supabase
        .from(TABLE_NAME)
        .select('id', { count: 'exact', head: true })
        .lt('abs_deviation_ms', saved.absDeviationMs),
      supabase
        .from(TABLE_NAME)
        .select('id', { count: 'exact', head: true })
        .eq('abs_deviation_ms', saved.absDeviationMs)
        .lt('created_at', saved.createdAt),
      supabase
        .from(TABLE_NAME)
        .select('id', { count: 'exact', head: true })
        .eq('mode', saved.mode)
        .lt('abs_deviation_ms', saved.absDeviationMs),
      supabase
        .from(TABLE_NAME)
        .select('id', { count: 'exact', head: true })
        .eq('mode', saved.mode)
        .eq('abs_deviation_ms', saved.absDeviationMs)
        .lt('created_at', saved.createdAt),
    ]);

    rankOverall = (overallBetter.count ?? 0) + (overallTied.count ?? 0) + 1;
    rankInMode = (modeBetter.count ?? 0) + (modeTied.count ?? 0) + 1;
  } catch (rankError) {
    console.warn('Rank calculation fallback used:', rankError);
  }

  return {
    entry: saved,
    rankOverall,
    rankInMode,
  };
}

function sanitizeNickname(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 20);
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;
  const supabase = createSupabaseAdminClient();

  if (supabase) {
    console.log('Leaderboard storage: Supabase connected');
  } else {
    console.log('Leaderboard storage: Local JSON fallback (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not set)');
  }

  app.use(express.json({ limit: '16kb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  app.get('/api/leaderboard', async (req: Request, res: Response) => {
    try {
      const modeParam = typeof req.query.mode === 'string' ? req.query.mode : 'all';
      const limitParam = Number(req.query.limit ?? 50);
      const limit = Number.isFinite(limitParam) ? Math.min(Math.max(Math.trunc(limitParam), 1), 100) : 50;

      if (supabase) {
        const result = await getLeaderboardFromSupabase(supabase, modeParam, limit);
        res.json(result);
        return;
      }

      const allEntries = sortEntries(await readLocalEntries());
      const filtered =
        modeParam !== 'all' && VALID_MODES.has(modeParam)
          ? allEntries.filter((entry) => entry.mode === modeParam)
          : allEntries;

      const ranked = filtered.slice(0, limit).map((entry, index) => ({
        ...entry,
        rank: index + 1,
      }));

      const exactHits = filtered.filter((entry) => entry.isExact777).length;
      const bestAbsDeviationMs = filtered.length > 0 ? filtered[0].absDeviationMs : null;

      res.json({
        entries: ranked,
        stats: {
          totalSubmissions: filtered.length,
          exactHits,
          bestAbsDeviationMs,
        },
      });
    } catch (error) {
      console.error('Failed to read leaderboard:', error);
      res.status(500).json({ error: '순위표를 불러오지 못했습니다. Supabase 설정과 테이블 생성 여부를 확인해 주세요.' });
    }
  });

  app.post('/api/leaderboard', async (req: Request, res: Response) => {
    try {
      const body = req.body as Record<string, unknown> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({ error: '잘못된 요청 형식입니다.' });
        return;
      }

      const nickname = sanitizeNickname(body.nickname);
      if (nickname.length < 1) {
        res.status(400).json({ error: '닉네임을 1자 이상 입력해 주세요.' });
        return;
      }

      const rawElapsed = Number(body.elapsedMs);
      if (!Number.isFinite(rawElapsed) || rawElapsed < 100 || rawElapsed > 60000) {
        res.status(400).json({ error: '유효하지 않은 타이머 기록입니다. (0.10초 ~ 60.00초)' });
        return;
      }

      const rawMode = typeof body.mode === 'string' ? body.mode : '';
      if (!VALID_MODES.has(rawMode)) {
        res.status(400).json({ error: '유효하지 않은 게임 모드입니다.' });
        return;
      }

      const roundedMs = Math.round(rawElapsed);
      const displaySeconds = (roundedMs / 1000).toFixed(2);
      const deviationMs = roundedMs - TARGET_MS;
      const absDeviationMs = Math.abs(deviationMs);
      const isExact777 = displaySeconds === '7.77';
      const isPerfectZeroMs = deviationMs === 0;

      if (supabase) {
        const savedResult = await saveRecordToSupabase(supabase, {
          nickname,
          mode: rawMode as TimerMode,
          elapsedMs: roundedMs,
          displaySeconds,
          deviationMs,
          absDeviationMs,
          isExact777,
          isPerfectZeroMs,
        });
        res.status(201).json(savedResult);
        return;
      }

      const entry: StoredEntry = {
        id: crypto.randomUUID(),
        nickname,
        mode: rawMode as TimerMode,
        elapsedMs: roundedMs,
        displaySeconds,
        deviationMs,
        absDeviationMs,
        isExact777,
        isPerfectZeroMs,
        createdAt: new Date().toISOString(),
      };

      const savedResult = await persistLocalEntry(entry);
      res.status(201).json({
        entry: savedResult.saved,
        rankInMode: savedResult.rankInMode,
        rankOverall: savedResult.rankOverall,
      });
    } catch (error) {
      const errObj = error as { code?: string; message?: string; details?: string; hint?: string } | null;
      console.error('Failed to save leaderboard record:', JSON.stringify(errObj ?? String(error)));

      let userMessage = '기록을 저장하는 중 오류가 발생했습니다. Supabase 설정과 테이블 생성 여부를 확인해 주세요.';
      if (errObj?.code === '42501') {
        userMessage =
          'Supabase 권한(RLS) 오류로 저장이 거부되었습니다. AI Studio Secrets에 anon 키가 아닌 service_role 키가 입력되어 있는지 확인해 주세요.';
      } else if (errObj?.code === '42P01' || errObj?.code === 'PGRST205') {
        userMessage =
          'Supabase에 leaderboard_records 테이블이 존재하지 않습니다. SQL Editor에서 테이블 생성 SQL을 실행해 주세요.';
      }

      res.status(500).json({ error: userMessage });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`7.77 Sensory Timer server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
