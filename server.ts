/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

dotenv.config();

const _filename = typeof __filename !== 'undefined' ? __filename : fileURLToPath(import.meta.url);
const _dirname = typeof __dirname !== 'undefined' ? __dirname : path.dirname(_filename);

// Check if we are running in production or if dist folder exists
const isProd = process.env.NODE_ENV === 'production' || fs.existsSync(path.resolve(_dirname, 'dist'));
const port = 3000;

async function startServer() {
  const app = express();
  app.use(express.json());

  const apiKey = process.env.GEMINI_API_KEY;
  const ai = new GoogleGenAI({
    apiKey: apiKey || '',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  // API router to run server-side Gemini file safety analysis
  app.post('/api/analyze-files', async (req, res) => {
    try {
      if (!apiKey) {
        return res.status(400).json({ 
          error: '請至右上角 [Settings > Secrets] 設定您的 GEMINI_API_KEY，以便啟用 AI 智慧清理分析建議！' 
        });
      }
      const { filesList, searchKeyword } = req.body;
      const fileContext = JSON.stringify(filesList || []);

      const response = await ai.models.generateContent({
        model: 'gemini-3.5-flash',
        contents: `你是一位專業的硬碟儲存空間清理與檔案分析大師。以下是使用者掃描本機資料夾得到的檔案列表：
${fileContext}

使用者搜尋關鍵字：${searchKeyword || '無'}

請以繁體中文 (Traditional Chinese) 進行分析並回傳一個包含分析結果的 JSON 物件。不要輸出任何 markdown 標記（如 \`\`\`json），直接輸出 JSON。格式如下：
{
  "summary": "對這批檔案的一個整體概括（如：發現大量的快取檔案與垃圾暫存，建議進行清理，包含多個大型重複影像...）",
  "safeToDeleteIds": ["哪些檔案 id 是可以安全刪除的（可為空陣列）"],
  "reasons": {
    "檔案ID": "繁體中文理由（為什麼建議刪除/不建議刪除）"
  },
  "tips": [
    "系統清理建議1",
    "系統清理建議2",
    "系統清理建議3"
  ]
}`,
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              safeToDeleteIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              reasons: {
                type: Type.OBJECT,
                description: '對應每個檔案ID的清理/保留原因',
              },
              tips: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['summary', 'safeToDeleteIds', 'reasons', 'tips'],
          },
        },
      });

      const text = response.text || '{}';
      res.setHeader('Content-Type', 'application/json');
      res.send(text);
    } catch (err: any) {
      console.error(err);
      res.status(500).json({ error: 'AI 分析時發生錯誤: ' + (err.message || err) });
    }
  });

  if (!isProd) {
    console.log('starting development server with Vite middleware...');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });
    app.use(vite.middlewares);
    
    app.use('*', async (req, res, next) => {
      try {
        const url = req.originalUrl;
        let template = fs.readFileSync(path.resolve(_dirname, 'index.html'), 'utf-8');
        template = await vite.transformIndexHtml(url, template);
        res.status(200).set({ 'Content-Type': 'text/html' }).end(template);
      } catch (e) {
        vite.ssrFixStacktrace(e as Error);
        next(e);
      }
    });
  } else {
    console.log('starting production server hosting dist/...');
    app.use(express.static(path.resolve(_dirname, 'dist')));
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(_dirname, 'dist', 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Express server running on http://0.0.0.0:${port}`);
  });
}

startServer();
