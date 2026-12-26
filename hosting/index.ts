import {GET,PUT,POST,DELETE} from './api'
const routes={GET,PUT,POST,DELETE}
export default {
  async fetch(request: Request, env: {ASSETS:{fetch:(r:Request)=>Promise<Response>}}) {
    if (new URL(request.url).pathname.startsWith('/api/')) {
      const handler=routes[request.method as keyof typeof routes]
      return handler? handler(request):new Response('Method not allowed',{status:405})
    }
    return env.ASSETS.fetch(request)
  }
}
