/**
 * Simple in-memory rate limiter middleware
 * For production, consider using Redis-based rate limiting
 */

// Rate limit configurations by endpoint pattern
const RATE_LIMITS = {
  // Strict limits for expensive operations
  '/api/instances/create': { windowMs: 60000, maxRequests: 5 },    // 5 per minute
  '/api/deposits/verify': { windowMs: 60000, maxRequests: 10 },    // 10 per minute

  // Moderate limits for regular API calls
  '/api/instances': { windowMs: 60000, maxRequests: 60 },          // 60 per minute
  '/api/balance': { windowMs: 60000, maxRequests: 60 },            // 60 per minute

  // Lenient limits for public endpoints
  '/api/treasury': { windowMs: 60000, maxRequests: 120 },          // 120 per minute
  '/api/pricing': { windowMs: 60000, maxRequests: 120 },           // 120 per minute
  '/health': { windowMs: 60000, maxRequests: 120 },                // 120 per minute

  // Default limit for unmatched routes
  default: { windowMs: 60000, maxRequests: 100 }                   // 100 per minute
};

// Store: Map<key, { count: number, resetTime: number }>
const requestCounts = new Map();

// Cleanup old entries periodically (every 5 minutes)
setInterval(() => {
  const now = Date.now();
  for (const [key, data] of requestCounts) {
    if (data.resetTime < now) {
      requestCounts.delete(key);
    }
  }
}, 5 * 60 * 1000);

/**
 * Get rate limit config for a path
 */
function getRateLimitConfig(path) {
  // Check for exact match first
  if (RATE_LIMITS[path]) {
    return RATE_LIMITS[path];
  }

  // Check for pattern matches (e.g., /api/instances/:id)
  for (const pattern of Object.keys(RATE_LIMITS)) {
    if (pattern === 'default') continue;

    // Convert pattern to regex (simple version)
    const regexPattern = pattern
      .replace(/:[^/]+/g, '[^/]+')  // :id -> [^/]+
      .replace(/\//g, '\\/');       // / -> \/

    const regex = new RegExp(`^${regexPattern}(?:/|$)`);
    if (regex.test(path)) {
      return RATE_LIMITS[pattern];
    }
  }

  return RATE_LIMITS.default;
}

/**
 * Get client identifier from request
 * Uses Authorization header (wallet address) or IP address
 */
function getClientId(req) {
  // Prefer wallet address from auth header
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return `wallet:${authHeader.slice(7)}`;
  }

  // Fall back to IP address
  const forwarded = req.headers['x-forwarded-for'];
  const ip = forwarded
    ? (Array.isArray(forwarded) ? forwarded[0] : forwarded.split(',')[0]).trim()
    : req.socket?.remoteAddress || 'unknown';

  return `ip:${ip}`;
}

/**
 * Rate limiter middleware factory
 */
export function rateLimiter(options = {}) {
  const {
    skip = () => false,           // Function to skip rate limiting
    keyGenerator = getClientId,   // Function to generate rate limit key
    handler = null                // Custom handler for rate limit exceeded
  } = options;

  return (req, res, next) => {
    // Skip if configured to skip
    if (skip(req)) {
      return next();
    }

    const config = getRateLimitConfig(req.path);
    const clientId = keyGenerator(req);
    const key = `${clientId}:${req.path}`;
    const now = Date.now();

    let data = requestCounts.get(key);

    // Initialize or reset if window expired
    if (!data || data.resetTime < now) {
      data = {
        count: 0,
        resetTime: now + config.windowMs
      };
    }

    data.count++;
    requestCounts.set(key, data);

    // Set rate limit headers
    res.setHeader('X-RateLimit-Limit', config.maxRequests);
    res.setHeader('X-RateLimit-Remaining', Math.max(0, config.maxRequests - data.count));
    res.setHeader('X-RateLimit-Reset', Math.ceil(data.resetTime / 1000));

    // Check if rate limit exceeded
    if (data.count > config.maxRequests) {
      const retryAfter = Math.ceil((data.resetTime - now) / 1000);
      res.setHeader('Retry-After', retryAfter);

      if (handler) {
        return handler(req, res, next);
      }

      return res.status(429).json({
        error: 'Too many requests',
        retryAfter,
        message: `Rate limit exceeded. Try again in ${retryAfter} seconds.`
      });
    }

    next();
  };
}

/**
 * Create a stricter rate limiter for specific routes
 */
export function strictRateLimiter(maxRequests, windowMs = 60000) {
  const store = new Map();

  return (req, res, next) => {
    const clientId = getClientId(req);
    const now = Date.now();

    let data = store.get(clientId);

    if (!data || data.resetTime < now) {
      data = { count: 0, resetTime: now + windowMs };
    }

    data.count++;
    store.set(clientId, data);

    if (data.count > maxRequests) {
      const retryAfter = Math.ceil((data.resetTime - now) / 1000);
      res.setHeader('Retry-After', retryAfter);
      return res.status(429).json({
        error: 'Too many requests',
        retryAfter
      });
    }

    next();
  };
}

export default rateLimiter;
