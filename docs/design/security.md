# MVP セキュリティ設計

## 6.1 認証・認可

### Supabase Auth設定
```typescript
// lib/supabase/auth.ts
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export function createClient() {
  const cookieStore = cookies();
  
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return cookieStore.get(name)?.value;
        },
        set(name: string, value: string, options: CookieOptions) {
          cookieStore.set({ name, value, ...options });
        },
        remove(name: string, options: CookieOptions) {
          cookieStore.set({ name, value: '', ...options });
        },
      },
    }
  );
}

// 認証ミドルウェア
export async function getSession() {
  const supabase = createClient();
  const { data: { session }, error } = await supabase.auth.getSession();
  
  if (error || !session) {
    throw new APIError('Unauthorized', 401);
  }
  
  return session;
}

// ユーザー権限チェック
export async function checkPermission(
  userId: string,
  resource: string,
  action: string
): Promise<boolean> {
  const supabase = createClient();
  
  const { data, error } = await supabase
    .from('permissions')
    .select('*')
    .eq('user_id', userId)
    .eq('resource', resource)
    .eq('action', action)
    .single();
  
  return !error && data !== null;
}
```

### APIルート保護
```typescript
// middleware.ts
import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';

export async function middleware(request: NextRequest) {
  const response = NextResponse.next();
  const supabase = createMiddlewareClient({ req: request, res: response });
  
  const { data: { session } } = await supabase.auth.getSession();
  
  // API保護
  if (request.nextUrl.pathname.startsWith('/api/') && 
      !request.nextUrl.pathname.startsWith('/api/auth/')) {
    if (!session) {
      return new Response('Unauthorized', { status: 401 });
    }
  }
  
  // ダッシュボード保護
  if (request.nextUrl.pathname.startsWith('/(dashboard)')) {
    if (!session) {
      const redirectUrl = request.nextUrl.clone();
      redirectUrl.pathname = '/login';
      return NextResponse.redirect(redirectUrl);
    }
  }
  
  return response;
}

export const config = {
  matcher: ['/api/:path*', '/(dashboard)/:path*'],
};
```

## 6.2 入力検証

### Zodスキーマ定義
```typescript
// lib/validations/todo.ts
import { z } from 'zod';

export const createTodoSchema = z.object({
  childTaskId: z.string().uuid('無効なタスクIDです'),
  title: z.string()
    .min(1, 'タイトルは必須です')
    .max(200, 'タイトルは200文字以内で入力してください'),
  description: z.string().max(1000).optional(),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '日付形式が正しくありません'),
  estimatedMinutes: z.number()
    .int('整数で入力してください')
    .min(15, '最小15分から設定できます')
    .max(480, '最大8時間まで設定できます'),
});

export const updateTodoSchema = z.object({
  status: z.enum(['pending', 'in_progress', 'completed', 'cancelled']).optional(),
  actualMinutes: z.number().int().min(0).max(480).optional(),
  completionRate: z.number().int().min(0).max(100).optional(),
});

// API使用例
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const validated = createTodoSchema.parse(body);
    
    // XSS対策: HTMLエスケープ
    validated.title = escapeHtml(validated.title);
    if (validated.description) {
      validated.description = escapeHtml(validated.description);
    }
    
    // SQLインジェクション対策はSupabaseが自動的に処理
    const todo = await createTodo(validated);
    
    return Response.json({ todo });
  } catch (error) {
    return handleAPIError(error);
  }
}
```

### サニタイゼーション
```typescript
// lib/security/sanitize.ts
import DOMPurify from 'isomorphic-dompurify';

export function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export function sanitizeRichText(html: string): string {
  return DOMPurify.sanitize(html, {
    ALLOWED_TAGS: ['b', 'i', 'u', 'p', 'br', 'ul', 'ol', 'li'],
    ALLOWED_ATTR: [],
  });
}
```

## 6.3 API セキュリティ

### レート制限
```typescript
// lib/rateLimit.ts
import { LRUCache } from 'lru-cache';

type Options = {
  uniqueTokenPerInterval?: number;
  interval?: number;
};

export function rateLimit(options?: Options) {
  const tokenCache = new LRUCache({
    max: options?.uniqueTokenPerInterval || 500,
    ttl: options?.interval || 60000, // 1分
  });

  return {
    check: (limit: number, token: string) =>
      new Promise<void>((resolve, reject) => {
        const tokenCount = (tokenCache.get(token) as number[]) || [0];
        if (tokenCount[0] === 0) {
          tokenCache.set(token, tokenCount);
        }
        tokenCount[0] += 1;

        const currentUsage = tokenCount[0];
        const isRateLimited = currentUsage >= limit;
        
        if (isRateLimited) {
          reject(new APIError('Rate limit exceeded', 429));
        } else {
          resolve();
        }
      }),
  };
}

// 使用例
const limiter = rateLimit({
  interval: 60 * 1000, // 1分
  uniqueTokenPerInterval: 500,
});

export async function POST(request: Request) {
  const session = await getSession();
  
  try {
    await limiter.check(10, session.user.id); // 1分間に10リクエストまで
  } catch {
    return new Response('Too Many Requests', { status: 429 });
  }
  
  // ... 通常の処理
}
```

### CORS設定
```typescript
// next.config.js
module.exports = {
  async headers() {
    return [
      {
        source: '/api/:path*',
        headers: [
          { key: 'Access-Control-Allow-Credentials', value: 'true' },
          { key: 'Access-Control-Allow-Origin', value: process.env.NEXT_PUBLIC_APP_URL },
          { key: 'Access-Control-Allow-Methods', value: 'GET,POST,PUT,DELETE,OPTIONS' },
          { key: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' },
        ],
      },
    ];
  },
};
```

## 6.4 データ保護

### 環境変数管理
```typescript
// lib/env.ts
import { z } from 'zod';

const envSchema = z.object({
  // Public
  NEXT_PUBLIC_APP_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string(),
  
  // Server only
  SUPABASE_SERVICE_KEY: z.string(),
  OPENAI_API_KEY: z.string(),
  SLACK_BOT_TOKEN: z.string(),
  SLACK_SIGNING_SECRET: z.string(),
  SENTRY_DSN: z.string().optional(),
});

export const env = envSchema.parse(process.env);
```

### 暗号化
```typescript
// lib/crypto.ts
import { createCipheriv, createDecipheriv, randomBytes } from 'crypto';

const algorithm = 'aes-256-gcm';
const secretKey = Buffer.from(process.env.ENCRYPTION_KEY!, 'hex');

export function encrypt(text: string): string {
  const iv = randomBytes(16);
  const cipher = createCipheriv(algorithm, secretKey, iv);
  
  let encrypted = cipher.update(text, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  
  const authTag = cipher.getAuthTag();
  
  return iv.toString('hex') + ':' + authTag.toString('hex') + ':' + encrypted;
}

export function decrypt(encryptedData: string): string {
  const parts = encryptedData.split(':');
  const iv = Buffer.from(parts[0], 'hex');
  const authTag = Buffer.from(parts[1], 'hex');
  const encrypted = parts[2];
  
  const decipher = createDecipheriv(algorithm, secretKey, iv);
  decipher.setAuthTag(authTag);
  
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  
  return decrypted;
}
```

## 6.5 監査ログ

### 監査ログ実装
```typescript
// lib/audit.ts
interface AuditLog {
  userId: string;
  action: string;
  resource: string;
  resourceId?: string;
  details?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
}

export async function logAudit(log: AuditLog) {
  const supabase = createClient();
  
  await supabase.from('audit_logs').insert({
    user_id: log.userId,
    action: log.action,
    resource: log.resource,
    resource_id: log.resourceId,
    details: log.details,
    ip_address: log.ipAddress,
    user_agent: log.userAgent,
    created_at: new Date().toISOString(),
  });
}

// 使用例
export async function DELETE(
  request: Request,
  { params }: { params: { id: string } }
) {
  const session = await getSession();
  
  // タスク削除処理
  await deleteTask(params.id);
  
  // 監査ログ記録
  await logAudit({
    userId: session.user.id,
    action: 'DELETE',
    resource: 'task',
    resourceId: params.id,
    ipAddress: request.headers.get('x-forwarded-for'),
    userAgent: request.headers.get('user-agent'),
  });
  
  return new Response(null, { status: 204 });
}
```

## 6.6 セキュリティチェックリスト

### 開発時チェックリスト
- [ ] すべてのAPIエンドポイントに認証チェック実装
- [ ] 入力値のバリデーション（Zod）実装
- [ ] XSS対策（HTMLエスケープ）実装
- [ ] SQLインジェクション対策（パラメータバインディング）確認
- [ ] CSRF対策（Supabase自動対応）確認
- [ ] 環境変数の適切な管理
- [ ] エラーメッセージに機密情報が含まれていないか確認
- [ ] HTTPSの強制
- [ ] セキュリティヘッダーの設定

### 本番環境チェックリスト
- [ ] デバッグモードOFF
- [ ] エラーログの適切な管理
- [ ] レート制限の実装
- [ ] 監査ログの有効化
- [ ] バックアップの設定
- [ ] Sentryエラー監視の設定
- [ ] 定期的なセキュリティアップデート確認