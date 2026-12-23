import { NextRequest, NextResponse } from 'next/server';
import { isAdminRequestAuthenticated } from '@/lib/admin-auth';
import {
  getGithubRecadosUrl,
  invalidateRecadosCache,
  listRemoteChurchRecados,
  writeLocalRecadosFile,
} from '@/lib/recados-store';
import { normalizeRecadosPayload } from '@/lib/recados-types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface GithubTargetConfig {
  owner: string;
  repo: string;
  branch: string;
  filePath: string;
}

function resolveRecadosGithubTarget(): GithubTargetConfig | null {
  const envRepo = (process.env.GITHUB_REPO || '').trim();
  const envBranch = (process.env.GITHUB_BRANCH || '').trim();
  const envPath = (process.env.GITHUB_RECADOS_FILE_PATH || '')
    .trim()
    .replace(/^\/+/, '');

  let owner = '';
  let repo = '';
  let branch = envBranch || 'main';
  let filePath = envPath || 'recados.json';

  if (envRepo && /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(envRepo)) {
    const [o, r] = envRepo.split('/');
    owner = o;
    repo = r;
  } else {
    try {
      const rawUrl = new URL(getGithubRecadosUrl());
      if (rawUrl.hostname === 'raw.githubusercontent.com') {
        const parts = rawUrl.pathname.split('/').filter(Boolean);
        if (parts.length >= 4) {
          owner = parts[0];
          repo = parts[1];
          if (parts[2] === 'refs' && parts[3] === 'heads' && parts.length >= 6) {
            branch = envBranch || parts[4];
            filePath = envPath || parts.slice(5).join('/');
          } else {
            branch = envBranch || parts[2];
            filePath = envPath || parts.slice(3).join('/');
          }
        }
      }
    } catch {
      // Fallback handled below
    }
  }

  if (!owner || !repo) {
    owner = 'matheuskauaa';
    repo = 'reporecmus';
  }

  if (
    !/^[a-zA-Z0-9_.-]+$/.test(owner) ||
    !/^[a-zA-Z0-9_.-]+$/.test(repo) ||
    !/^[a-zA-Z0-9._/-]+$/.test(branch) ||
    !filePath ||
    filePath.includes('..') ||
    filePath.startsWith('/')
  ) {
    return null;
  }

  return { owner, repo, branch, filePath };
}

export async function GET(req: NextRequest) {
  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  const target = resolveRecadosGithubTarget();
  const hasToken = Boolean((process.env.GITHUB_TOKEN || '').trim());
  const data = await listRemoteChurchRecados({ forceFresh: true });

  return NextResponse.json({
    configured: Boolean(hasToken && target),
    hasToken,
    target: target
      ? {
          repo: `${target.owner}/${target.repo}`,
          branch: target.branch,
          filePath: target.filePath,
        }
      : null,
    data,
  });
}

export async function POST(req: NextRequest) {
  if (!isAdminRequestAuthenticated(req)) {
    return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
  }

  try {
    const body = (await req.json()) as {
      recados?: unknown;
      commitMessage?: unknown;
    };

    const normalized = normalizeRecadosPayload(body?.recados ?? body);
    writeLocalRecadosFile(normalized);
    invalidateRecadosCache();

    const token = (process.env.GITHUB_TOKEN || '').trim();
    const target = resolveRecadosGithubTarget();

    if (!target) {
      return NextResponse.json(
        { error: 'Configuração de repositório GitHub inválida.' },
        { status: 500 }
      );
    }

    if (!token) {
      return NextResponse.json(
        {
          ok: false,
          needsToken: true,
          savedLocally: true,
          data: normalized,
          repo: `${target.owner}/${target.repo}`,
          branch: target.branch,
          filePath: target.filePath,
          error:
            'GITHUB_TOKEN não configurado no servidor. Os recados foram salvos localmente; adicione GITHUB_TOKEN para enviar direto ao GitHub ou baixe o recados.json.',
        },
        { status: 412 }
      );
    }

    const encodedFilePath = target.filePath
      .split('/')
      .map((seg) => encodeURIComponent(seg))
      .join('/');

    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(
      target.owner
    )}/${encodeURIComponent(target.repo)}/contents/${encodedFilePath}`;

    const commonHeaders: Record<string, string> = {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'rec-music-recados-sync',
    };

    let existingSha: string | undefined;
    const getRes = await fetch(
      `${apiUrl}?ref=${encodeURIComponent(target.branch)}`,
      {
        method: 'GET',
        headers: commonHeaders,
        cache: 'no-store',
        signal: AbortSignal.timeout(8000),
      }
    );

    if (getRes.ok) {
      const fileInfo = (await getRes.json()) as { sha?: string };
      if (typeof fileInfo.sha === 'string' && fileInfo.sha) {
        existingSha = fileInfo.sha;
      }
    } else if (getRes.status !== 404) {
      return NextResponse.json(
        {
          error:
            getRes.status === 401 || getRes.status === 403
              ? 'Token do GitHub sem permissão de leitura/escrita neste repositório.'
              : `Falha ao consultar recados.json no GitHub (HTTP ${getRes.status}).`,
        },
        { status: 502 }
      );
    }

    const jsonString = `${JSON.stringify(normalized, null, 2)}\n`;
    const contentBase64 = Buffer.from(jsonString, 'utf-8').toString('base64');
    const safeCommitMsg =
      typeof body?.commitMessage === 'string' && body.commitMessage.trim()
        ? body.commitMessage.trim().slice(0, 140)
        : `Atualiza recados.json via painel REC Music (${normalized.recados.length} recados)`;

    const putRes = await fetch(apiUrl, {
      method: 'PUT',
      headers: {
        ...commonHeaders,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        message: safeCommitMsg,
        content: contentBase64,
        branch: target.branch,
        ...(existingSha ? { sha: existingSha } : {}),
      }),
      signal: AbortSignal.timeout(12000),
    });

    if (!putRes.ok) {
      return NextResponse.json(
        {
          error:
            putRes.status === 401 || putRes.status === 403
              ? 'Permissão negada no GitHub. Confirme se o GITHUB_TOKEN possui escopo Contents: Read and Write.'
              : `Erro ao salvar recados.json no GitHub (HTTP ${putRes.status}).`,
        },
        { status: 502 }
      );
    }

    const putData = (await putRes.json()) as {
      commit?: { sha?: string };
    };

    invalidateRecadosCache();

    return NextResponse.json({
      ok: true,
      repo: `${target.owner}/${target.repo}`,
      branch: target.branch,
      filePath: target.filePath,
      commitSha: putData.commit?.sha || null,
      data: normalized,
    });
  } catch (err) {
    console.error('Recados GitHub sync error:', err);
    return NextResponse.json(
      { error: 'Erro interno ao sincronizar recados.json com o GitHub.' },
      { status: 500 }
    );
  }
}
