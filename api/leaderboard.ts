import { createClient } from '@supabase/supabase-js';
import type { IncomingMessage, ServerResponse } from 'node:http';

interface VercelRequest extends IncomingMessage {
  query?: Record<string, string | string[] | undefined>;
  body?: unknown;
  method?: string;
}

interface VercelResponse extends ServerResponse {
  status: (statusCode: number) => VercelResponse;
  json: (body: unknown) => VercelResponse;
}

type TimerMode = 'sensory' | 'blind' | 'visible';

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
const TABLE_NAME = 'leaderboard_records';
const VALID_MODES = new Set<string>(['sensory', 'blind', 'visible']);

function getSupabaseClient() {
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

function mapSupabaseRow(row: SupabaseRow) {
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

function sanitizeNickname(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 20);
}

function parseQuery(req: VercelRequest): { modeParam: string; limit: number } {
  const urlParams = new URL(req.url || '/', 'http://localhost').searchParams;
  const rawMode = req.query?.mode;
  const modeParam =
    typeof rawMode === 'string'
      ? rawMode
      : urlParams.get('mode') || 'all';

  const rawLimit = req.query?.limit;
  const limitValue =
    typeof rawLimit === 'string'
      ? Number(rawLimit)
      : Number(urlParams.get('limit') ?? 50);

  const limit = Number.isFinite(limitValue)
    ? Math.min(Math.max(Math.trunc(limitValue), 1), 100)
    : 50;

  return { modeParam, limit };
}

function parseBody(rawBody: unknown): Record<string, unknown> | null {
  if (!rawBody) return null;
  if (typeof rawBody === 'string') {
    try {
      const parsed: unknown = JSON.parse(rawBody);
      return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }
  if (typeof rawBody === 'object') {
    return rawBody as Record<string, unknown>;
  }
  return null;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const supabase = getSupabaseClient();
  if (!supabase) {
    res.status(500).json({
      error: 'Vercel 환경 변수에 SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 설정되어 있지 않습니다.',
    });
    return;
  }

  if (req.method === 'GET') {
    try {
      const { modeParam, limit } = parseQuery(req);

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

      if (modeParam !== 'all' && VALID_MODES.has(modeParam)) {
        listQuery = listQuery.eq('mode', modeParam);
        exactCountQuery = exactCountQuery.eq('mode', modeParam);
      }

      const [listResult, exactResult] = await Promise.all([listQuery, exactCountQuery]);

      if (listResult.error) throw listResult.error;
      if (exactResult.error) throw exactResult.error;

      const rows = (listResult.data ?? []) as SupabaseRow[];
      const ranked = rows.map((row, index) => ({
        ...mapSupabaseRow(row),
        rank: index + 1,
      }));

      res.status(200).json({
        entries: ranked,
        stats: {
          totalSubmissions: listResult.count ?? ranked.length,
          exactHits: exactResult.count ?? 0,
          bestAbsDeviationMs: ranked.length > 0 ? ranked[0].absDeviationMs : null,
        },
      });
    } catch (error) {
      console.error('Vercel GET /api/leaderboard failed:', JSON.stringify(error));
      res.status(500).json({
        error: '순위표를 불러오지 못했습니다. Supabase 설정과 테이블 생성 여부를 확인해 주세요.',
      });
    }
    return;
  }

  if (req.method === 'POST') {
    try {
      const body = parseBody(req.body);
      if (!body) {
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

      const { data, error } = await supabase
        .from(TABLE_NAME)
        .insert({
          nickname,
          mode: rawMode as TimerMode,
          elapsed_ms: roundedMs,
          display_seconds: displaySeconds,
          deviation_ms: deviationMs,
          abs_deviation_ms: absDeviationMs,
          is_exact_777: isExact777,
          is_perfect_zero_ms: isPerfectZeroMs,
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

      res.status(201).json({
        entry: saved,
        rankOverall,
        rankInMode,
      });
    } catch (error) {
      const errObj = error as { code?: string; message?: string } | null;
      console.error('Vercel POST /api/leaderboard failed:', JSON.stringify(errObj ?? String(error)));

      let userMessage = '기록을 저장하는 중 오류가 발생했습니다. Supabase 설정과 테이블 생성 여부를 확인해 주세요.';
      if (errObj?.code === '42501') {
        userMessage =
          'Supabase 권한(RLS) 오류로 저장이 거부되었습니다. Secret 키를 사용하거나 RLS 정책을 확인해 주세요.';
      } else if (errObj?.code === '42P01' || errObj?.code === 'PGRST205') {
        userMessage =
          'Supabase에 leaderboard_records 테이블이 존재하지 않습니다. SQL Editor에서 테이블 생성 SQL을 실행해 주세요.';
      }

      res.status(500).json({ error: userMessage });
    }
    return;
  }

  res.status(405).json({ error: 'Method Not Allowed' });
}
