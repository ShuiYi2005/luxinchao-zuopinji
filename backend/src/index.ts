import 'dotenv/config';
import { app } from './app.js';

const DEFAULT_PORT = 3000;
const port = Number(process.env.PORT ?? DEFAULT_PORT);

app.listen(port, (): void => {
  console.log(`LabelOps API running on :${port}`);
});
