// Cloudflare Cron Trigger only. Set HEALTH_URL as a secret, never in source.
export default {
  async scheduled(event, env) {
    const url = env.HEALTH_URL
    if (!/^https:\/\/[a-z0-9-]+\.onrender\.com\/api\/health$/.test(url || '')) {
      throw new Error('Invalid health check configuration')
    }
    for (let attempt = 1; attempt <= 2; attempt++) {
      const start = Date.now()
      let status = 0
      try {
        const response = await fetch(url, {
          redirect: 'error',
          headers: { Accept: 'application/json', 'Cache-Control': 'no-cache' },
          signal: AbortSignal.timeout(65000)
        })
        status = response.status
        if (status === 200 && response.headers.get('Content-Type')?.includes('application/json')) {
          const data = await response.json()
          if (data?.ok === true && data.mode === 'production' && data.storage === 'postgres') {
            console.log({ event: 'health_ok', at: event.scheduledTime, attempt, ms: Date.now() - start })
            return
          }
        } else {
          await response.body?.cancel()
        }
      } catch { /* Never log the request URL or response body. */ }
      console.warn({ event: 'unhealthy', at: event.scheduledTime, status: status || 'network_error', attempt })
      if (attempt === 1) await new Promise(resolve => setTimeout(resolve, 10000))
    }
    throw new Error('Health check failed twice')
  }
}
