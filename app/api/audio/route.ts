import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs';
import path from 'node:path';

export const runtime = 'nodejs';

function resolveAudioFile(): { filePath: string; contentType: string } | null {
  const mp3Path = path.join(process.cwd(), 'public', 'audio', 'sessao-louvor.mp3');
  if (fs.existsSync(mp3Path)) {
    return { filePath: mp3Path, contentType: 'audio/mpeg' };
  }
  const wavPath = path.join(
    process.cwd(),
    'public',
    'assets',
    'aistudio',
    'teste_1_remas_f34a661f.wav'
  );
  if (fs.existsSync(wavPath)) {
    return { filePath: wavPath, contentType: 'audio/wav' };
  }
  return null;
}

export async function HEAD() {
  const file = resolveAudioFile();
  if (!file) {
    return new NextResponse(null, { status: 404 });
  }
  const stat = fs.statSync(file.filePath);
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Content-Type': file.contentType,
      'Content-Length': String(stat.size),
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}

export async function GET(req: NextRequest) {
  const file = resolveAudioFile();
  if (!file) {
    return NextResponse.json({ error: 'Audio file not found' }, { status: 404 });
  }

  const stat = fs.statSync(file.filePath);
  const fileSize = stat.size;
  const range = req.headers.get('range');

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (!match) {
      return new NextResponse('Invalid Range', {
        status: 416,
        headers: { 'Content-Range': `bytes */${fileSize}` },
      });
    }

    const start = match[1] ? Number.parseInt(match[1], 10) : 0;
    const end = match[2]
      ? Math.min(Number.parseInt(match[2], 10), fileSize - 1)
      : Math.min(start + 1024 * 1024 - 1, fileSize - 1);

    if (Number.isNaN(start) || Number.isNaN(end) || start > end || start >= fileSize) {
      return new NextResponse('Requested Range Not Satisfiable', {
        status: 416,
        headers: { 'Content-Range': `bytes */${fileSize}` },
      });
    }

    const chunkSize = end - start + 1;
    const nodeStream = fs.createReadStream(file.filePath, { start, end });
    let closed = false;
    const webStream = new ReadableStream({
      start(controller) {
        nodeStream.on('data', (chunk) => {
          if (!closed) {
            try {
              controller.enqueue(chunk);
            } catch {
              closed = true;
              nodeStream.destroy();
            }
          }
        });
        nodeStream.on('end', () => {
          if (!closed) {
            closed = true;
            try {
              controller.close();
            } catch {
              // Already closed
            }
          }
        });
        nodeStream.on('error', (err) => {
          if (!closed) {
            closed = true;
            controller.error(err);
          }
        });
      },
      cancel() {
        closed = true;
        nodeStream.destroy();
      },
    });

    return new NextResponse(webStream, {
      status: 206,
      headers: {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': String(chunkSize),
        'Content-Type': file.contentType,
        'Cache-Control': 'public, max-age=3600',
      },
    });
  }

  const nodeStream = fs.createReadStream(file.filePath);
  let closed = false;
  const webStream = new ReadableStream({
    start(controller) {
      nodeStream.on('data', (chunk) => {
        if (!closed) {
          try {
            controller.enqueue(chunk);
          } catch {
            closed = true;
            nodeStream.destroy();
          }
        }
      });
      nodeStream.on('end', () => {
        if (!closed) {
          closed = true;
          try {
            controller.close();
          } catch {
            // Already closed
          }
        }
      });
      nodeStream.on('error', (err) => {
        if (!closed) {
          closed = true;
          controller.error(err);
        }
      });
    },
    cancel() {
      closed = true;
      nodeStream.destroy();
    },
  });

  return new NextResponse(webStream, {
    status: 200,
    headers: {
      'Content-Length': String(fileSize),
      'Content-Type': file.contentType,
      'Accept-Ranges': 'bytes',
      'Cache-Control': 'public, max-age=3600',
    },
  });
}
