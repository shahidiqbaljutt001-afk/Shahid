import { isSafeApiOrigin } from '../_shared/auth.ts';
import { errorResponse, jsonResponse, type PagesContext } from '../_shared/cfTypes.ts';
import { handleAdminAndGamesRoutes } from '../_shared/routes/adminAndGames.ts';
import { handleAuthAndProfileRoutes } from '../_shared/routes/authProfile.ts';
import { handleEconomyRoutes } from '../_shared/routes/economy.ts';
import { handleRoomsRoutes } from '../_shared/routes/rooms.ts';
import { handleSocialRoutes } from '../_shared/routes/social.ts';

export async function onRequest(context: PagesContext): Promise<Response> {
  const { request, env } = context;

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204 });
  }

  if (!isSafeApiOrigin(request)) {
    return errorResponse('Forbidden origin.', 403);
  }

  if (!env?.DB) {
    return jsonResponse(
      { error: 'Cloudflare D1 binding "DB" is not configured. Bind your D1 database in wrangler.toml / Pages settings.' },
      503
    );
  }

  const url = new URL(request.url);
  const pathname = url.pathname;

  try {
    const res =
      (await handleAuthAndProfileRoutes(request, env, pathname)) ||
      (await handleEconomyRoutes(request, env, pathname)) ||
      (await handleRoomsRoutes(request, env, pathname)) ||
      (await handleSocialRoutes(request, env, pathname)) ||
      (await handleAdminAndGamesRoutes(request, env, pathname));

    if (res) return res;
    return errorResponse(`API endpoint not found: ${pathname}`, 404);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Internal server error.';
    console.error('[Pages API Error]', pathname, message);
    return errorResponse(message, 500);
  }
}
