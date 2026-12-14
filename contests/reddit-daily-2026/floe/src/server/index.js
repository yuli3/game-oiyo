// Devvit entry: wires Reddit's redis, Reddit API and request context into the Floe routes.
import { context, createServer, getServerPort, reddit, redis } from '@devvit/web/server';
import { createApp } from './app.js';

const app = createApp({
  redis,
  reddit,
  getContext: () => ({
    userId: context.userId,
    postId: context.postId,
    subredditName: context.subredditName,
    postData: context.postData,
  }),
});

const server = createServer(app);
server.on('error', (err) => console.error(`server error; ${err.stack}`));
server.listen(getServerPort());
