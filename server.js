const express = require('express');
const cors = require('cors');
const axios = require('axios');
const cheerio = require('cheerio');

const app = express();
const PORT = 8787;

// Middleware
app.use(cors());
app.use(express.json());

// Yksinkertainen reseptin parsinta
function parseRecipe(html, url) {
  const $ = cheerio.load(html);
  
  // Yritä löytää reseptin tiedot yleisimmistä paikoista
  let title = $('h1').first().text().trim() || 
              $('[class*="title"]').first().text().trim() || 
              $('title').text().trim();
  
  let description = $('[class*="description"]').first().text().trim() ||
                   $('meta[name="description"]').attr('content') || '';
  
  // Yritä löytää ainesosat
  let ingredients = [];
  $('[class*="ingredient"], [class*="recipe-ingredient"], li').each((i, elem) => {
    const text = $(elem).text().trim();
    if (text && text.length > 3 && text.length < 200) {
      // Yksinkertainen heuristiikka ainesosille
      if (text.match(/\d+/) && (text.includes('g') || text.includes('dl') || text.includes('tl') || text.includes('rkl'))) {
        ingredients.push(text);
      }
    }
  });
  
  // Yritä löytää vaiheet
  let steps = [];
  $('[class*="step"], [class*="instruction"], ol li, .recipe-instructions li').each((i, elem) => {
    const text = $(elem).text().trim();
    if (text && text.length > 10) {
      steps.push(text);
    }
  });
  
  // Jos ei löydy vaiheita, yritä p-elementeistä
  if (steps.length === 0) {
    $('p').each((i, elem) => {
      const text = $(elem).text().trim();
      if (text.length > 20 && text.length < 500) {
        steps.push(text);
      }
    });
  }
  
  return {
    title: title || 'Tuntematon resepti',
    description: description,
    ingredients: ingredients.length > 0 ? ingredients : ['Ainesosia ei löytynyt'],
    steps: steps.length > 0 ? steps : ['Vaiheita ei löytynyt'],
    yields: '4 annosta', // Oletusarvo
    source: url
  };
}

// Ingest endpoint
app.post('/ingest', async (req, res) => {
  try {
    const { url } = req.body;
    
    if (!url) {
      return res.status(400).json({ error: 'URL puuttuu' });
    }
    
    console.log('Haetaan reseptiä:', url);
    
    // Hae sivun sisältö
    const response = await axios.get(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36'
      },
      timeout: 10000
    });
    
    // Parsitse resepti
    const recipe = parseRecipe(response.data, url);
    
    console.log('Resepti parsittu:', recipe.title);
    res.json(recipe);
    
  } catch (error) {
    console.error('Virhe:', error.message);
    
    if (error.code === 'ENOTFOUND') {
      res.status(400).json({ error: 'Sivua ei löytynyt. Tarkista URL.' });
    } else if (error.code === 'ECONNREFUSED') {
      res.status(400).json({ error: 'Yhteys evätty. Tarkista URL.' });
    } else if (error.response && error.response.status === 404) {
      res.status(404).json({ error: 'Sivua ei löytynyt (404)' });
    } else {
      res.status(500).json({ error: 'Palvelinvirhe: ' + error.message });
    }
  }
});

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'Recipe backend toimii' });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`🍳 Recipe backend käynnissä portissa ${PORT}`);
  console.log(`📡 Health check: http://localhost:${PORT}/health`);
  console.log(`📱 Mobile access: http://192.168.1.20:${PORT}/health`);
});
