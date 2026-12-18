import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const HOST = '0.0.0.0';

// Shared module-scope Gemini TTS client (v1beta required for speechMetadata & speechConfig)
const ttsAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

const STORY_SCRIPTS = {
  bunny: [
    {
      text: 'Truyện: Chú Thỏ Con Chia Cà Rốt. Một buổi sáng nắng ấm, Thỏ Con quàng chiếc khăn xanh đi dạo ngoài bãi cỏ. Bỗng nhiên, Thỏ Con nhìn thấy một chùm lá xanh rì nhô lên khỏi mặt đất. Chạy lại gần xem, hóa ra là một củ cà rốt to ơi là to, màu cam tươi rói! Thỏ Con tròn xoe mắt reo lên: “Ôi chao, củ cà rốt này đẹp quá trời luôn!”',
      style:
        'Warm, sweet, gentle Southern Vietnamese (Miền Tây Nam Bộ) female kindergarten storyteller reading a bedtime picture book to a toddler. Natural melodic ups and downs, soft smile in the voice, unhurried pace with gentle pauses, delighted excitement on the dialogue.',
    },
    {
      text: 'Thỏ Con nắm chặt chùm lá xanh, nhổ mãi mà củ cà rốt cứ nằm im re. Thỏ Con hít một hơi thật sâu rồi kéo mạnh: “Hò dô ta… một, hai, ba… bật lên nào!” Củ cà rốt bật phóc ra khỏi đất, làm Thỏ Con té ngồi cái bịch xuống bãi cỏ mà cười khúc khích thích thú.',
      style:
        'Playful, expressive Southern Vietnamese (Miền Tây Nam Bộ) female children storyteller. Lively rhythmic effort on "Hò dô ta... một, hai, ba... bật lên nào!", then bright cheerful warmth and a gentle smiling chuckle at the end.',
    },
    {
      text: 'Thỏ Con ôm củ cà rốt bự chảng, nhảy lon ton trên con đường đầy hoa vàng. Đi được một đoạn, Thỏ Con gặp bạn Sóc Nâu đuôi xù và bạn Hươu Con đốm trắng đang đi chơi cùng nhau. Thỏ Con liền mỉm cười vẫy tay gọi: “Sóc Nâu ơi, Hươu Con ơi! Mình mới tìm được củ cà rốt ngon lắm nè, lại ăn chung nha!”',
      style:
        'Warm, cheerful, affectionate Southern Vietnamese (Miền Tây Nam Bộ) female storyteller. Friendly, sweet, inviting voice when Thỏ Con calls out to Sóc Nâu and Hươu Con, clear natural phrasing with soft pauses.',
    },
    {
      text: 'Ba người bạn cùng mang củ cà rốt ra con suối nhỏ trong veo giữa rừng. Thỏ Con và Sóc Nâu nhẹ tay kỳ cọ từng chút đất cát, còn Hươu Con thì cúi đầu cổ vũ. Nước suối bắn lên mát rượi, chẳng mấy chốc củ cà rốt đã sạch bong, bóng loáng dưới ánh nắng mai.',
      style:
        'Gentle, refreshing, soothing Southern Vietnamese (Miền Tây Nam Bộ) female children storyteller. Light bubbly warmth describing the sparkling forest brook and friends helping each other, calm clear pacing.',
    },
    {
      text: 'Cả ba trải chiếc khăn ca rô dưới gốc cây nở đầy hoa trắng. Thỏ Con chia đều những khoanh cà rốt giòn rụm, ngọt lịm cho Sóc Nâu và Hươu Con. Ba bạn vừa nhâm nhi rộp rộp, vừa kể chuyện cười giòn tan, thấy món cà rốt hôm nay sao mà ngon đến lạ!',
      style:
        'Cozy, joyful, heartwarming Southern Vietnamese (Miền Tây Nam Bộ) female storyteller. Happy picnic warmth, playful emphasis on "giòn rụm, ngọt lịm" and "rộp rộp", soft loving cadence.',
    },
    {
      text: 'Nắng chiều ngả vàng dịu nhẹ, những bông bồ công anh bay lơ lửng trong gió. Thỏ Con, Sóc Nâu và Hươu Con nắm tay nhau tung tăng đi về nhà. Bé ơi, khi mình biết chia sẻ món ngon với bạn bè, niềm vui sẽ nhân lên gấp đôi đó nghen! Bé thật là ngoan quá hà!',
      style:
        'Soft, tender, loving bedtime Southern Vietnamese (Miền Tây Nam Bộ) female storyteller. Slow peaceful evening warmth, gentle affectionate encouragement on the closing lesson for the child.',
    },
  ],
  duck: [
    {
      text: 'Truyện: Bé Vịt Vàng Tập Bơi. Sáng sớm bên ao sen nở đầy hoa hồng thắm, Mẹ Vịt dẫn Bé Vịt Vàng ra bờ cỏ xanh tập bơi. Vịt Vàng khẽ nhúng một bàn chân nhỏ xíu xuống mặt nước mát lạnh rồi vội rụt lại, có chút ngại ngùng. Bé khe khẽ hỏi mẹ: “Mẹ ơi, xuống nước có sâu không ạ?”',
      style:
        'Gentle, warm, melodic Southern Vietnamese (Miền Tây Nam Bộ) female children storyteller. Calm countryside morning atmosphere, tender adorable shy voice for Bé Vịt Vàng asking mother duck, soft natural pauses.',
    },
    {
      text: 'Mẹ Vịt cười hiền, nhẹ nhàng bơi xuống trước làm mẫu rồi dang đôi cánh trắng gọi con: “Không sao đâu con ơi, nước mát lắm, có mẹ ở ngay bên cạnh nè!” Trên lá sen xanh, bạn Ếch Xanh gật gù cười tươi, còn chị Chuồn Chuồn Đỏ thì bay vù qua vẫy cánh cổ vũ Vịt Vàng.',
      style:
        'Loving, reassuring, warm Southern Vietnamese (Miền Tây Nam Bộ) female storyteller. Soft encouraging motherly tone for Mẹ Vịt, then bright playful cheerfulness describing Ếch Xanh and Chuồn Chuồn Đỏ.',
    },
    {
      text: 'Nghe lời mẹ, Vịt Vàng hít một hơi thật sâu, khép nhẹ đôi cánh rồi thả mình xuống làn nước trong veo. Ồ, kỳ diệu quá! Thì ra mình nổi bồng bềnh lên được rồi nè! Bạn Ếch Xanh vỗ tay reo hò, còn bạn Rùa Con thì bơi lại khen: “Vịt Vàng giỏi quá trời luôn!”',
      style:
        'Expressive, joyful Southern Vietnamese (Miền Tây Nam Bộ) female storyteller. Soft anticipation on taking a deep breath, delighted wonder on "Ồ, kỳ diệu quá!", and enthusiastic cheerful praise from the friends.',
    },
    {
      text: 'Hết sợ rồi, Vịt Vàng hào hứng đạp hai chân nhỏ lạch bạch, tạo nên bao nhiêu là vòng sóng lăn tăn. Những giọt nước trong vắt bắn lên lấp lánh dưới nắng mai. Phía dưới làn nước, một chú cá nhỏ màu cam khẽ ngoe nguẩy đuôi bơi ngang, làm Vịt Vàng thích chí cười rộn rã.',
      style:
        'Playful, sparkling, upbeat Southern Vietnamese (Miền Tây Nam Bộ) female children storyteller. Light bouncy rhythm conveying paddling and splashing water droplets, smiling joyful delivery.',
    },
    {
      text: 'Chẳng mấy chốc, Vịt Vàng đã bơi thật êm và vững vàng bên cạnh Mẹ Vịt, bạn Ếch Xanh và bạn Rùa Con. Ánh nắng chiều vàng óng trải dài trên mặt ao sen, mấy chú chuồn chuồn bay lượn vui vẻ khắp nơi. Vịt Vàng cười tít mắt vì hôm nay mình đã tự biết bơi rồi!',
      style:
        'Warm, proud, happy Southern Vietnamese (Miền Tây Nam Bộ) female storyteller. Peaceful golden-hour glow, heartfelt pride and joyful smile as Vịt Vàng swims confidently.',
    },
    {
      text: 'Hoàng hôn buông xuống dịu êm, vài chú đom đóm nhỏ bắt đầu lấp lánh quanh khóm sen. Bé Vịt Vàng bơi lại rúc đầu thật êm vào đôi cánh trắng ấm áp của Mẹ Vịt. Bé ơi, việc gì mới ban đầu cũng hơi bỡ ngỡ, nhưng chỉ cần mạnh dạn thử từng chút một, bé nhất định sẽ làm được thôi nha!',
      style:
        'Tender, soothing, loving bedtime Southern Vietnamese (Miền Tây Nam Bộ) female storyteller. Slow comforting evening cadence like a mother tucking her child in, warm encouraging ending.',
    },
  ],
};

const TTS_CACHE_DIR = '/tmp/be_hoc_vui_tts_cache_v2';
try {
  fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
} catch {}
const ttsMemCache = new Map();
const ttsInflight = new Map();

async function synthesizeGeminiStoryAudio(storyId, pageIdx) {
  const pages = STORY_SCRIPTS[storyId];
  if (!pages || pageIdx < 0 || pageIdx >= pages.length) return null;

  const cacheKey = `${storyId}_${pageIdx}`;
  if (ttsMemCache.has(cacheKey)) return ttsMemCache.get(cacheKey);

  const diskPath = path.join(TTS_CACHE_DIR, `${cacheKey}.wav`);
  if (fs.existsSync(diskPath)) {
    const buf = fs.readFileSync(diskPath);
    ttsMemCache.set(cacheKey, buf);
    return buf;
  }

  if (!ttsAi) return null;
  if (ttsInflight.has(cacheKey)) return ttsInflight.get(cacheKey);

  const { text, style } = pages[pageIdx];
  const task = (async () => {
    try {
      const response = await ttsAi.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text,
                speechMetadata: { style },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' },
            },
          },
        },
      });

      const base64Audio =
        response?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) return null;

      const wavBuffer = Buffer.from(base64Audio, 'base64');
      ttsMemCache.set(cacheKey, wavBuffer);
      try {
        fs.writeFileSync(diskPath, wavBuffer);
      } catch {}
      return wavBuffer;
    } finally {
      ttsInflight.delete(cacheKey);
    }
  })();

  ttsInflight.set(cacheKey, task);
  return task;
}

const BLOCKED_PATHS = new Set([
  '/server.js',
  '/package.json',
  '/package-lock.json',
  '/metadata.json',
]);

app.use((req, res, next) => {
  if (
    BLOCKED_PATHS.has(req.path) ||
    req.path === '/node_modules' ||
    req.path.startsWith('/node_modules/')
  ) {
    return res.status(404).send('Not Found');
  }
  next();
});

app.get('/api/story-tts/:storyId/:pageIndex', async (req, res) => {
  const storyId = String(req.params.storyId || '');
  const pageIdx = Number.parseInt(String(req.params.pageIndex || ''), 10);
  if (
    !Object.prototype.hasOwnProperty.call(STORY_SCRIPTS, storyId) ||
    !Number.isInteger(pageIdx) ||
    pageIdx < 0 ||
    pageIdx >= STORY_SCRIPTS[storyId].length
  ) {
    return res.status(400).json({ error: 'Invalid story or page index' });
  }

  if (!ttsAi) {
    return res.status(503).json({ error: 'Expressive TTS service unavailable' });
  }

  try {
    const wav = await synthesizeGeminiStoryAudio(storyId, pageIdx);
    if (!wav) {
      return res.status(502).json({ error: 'Failed to generate audio' });
    }
    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    return res.send(wav);
  } catch (err) {
    const msg = err && err.message ? err.message : 'TTS synthesis error';
    return res.status(502).json({ error: msg });
  }
});

app.use(
  express.static(__dirname, {
    dotfiles: 'ignore',
    setHeaders: (res, filePath) => {
      if (
        filePath.endsWith('.html') ||
        filePath.endsWith('sw.js') ||
        filePath.endsWith('version.json')
      ) {
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      }
    },
  })
);

app.use((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return res.status(404).send('Not Found');
  }
  res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, HOST, () => {
  console.log(`Server running at http://${HOST}:${PORT}`);
});
