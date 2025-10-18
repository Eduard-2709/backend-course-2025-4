const { program } = require('commander');
const http = require('http');
const fs = require('fs').promises;
const { XMLBuilder } = require('fast-xml-parser');

// Парсинг аргументів командного рядка
program
    .requiredOption('-i, --input <path>', 'шлях до JSON файлу')
    .requiredOption('-h, --host <address>', 'адреса сервера')
    .requiredOption('-p, --port <number>', 'порт сервера')
    .parse(process.argv);

const options = program.opts();

// Перевірка обов'язкових параметрів
if (!options.input || !options.host || !options.port) {
    console.error('Помилка: Всі параметри (-i, -h, -p) є обов\'язковими');
    process.exit(1);
}

// Асинхронне читання JSON файлу
async function readJSONFile(filePath) {
    try {
        const data = await fs.readFile(filePath, 'utf8');
        const lines = data.trim().split('\n');
        return lines.map(line => JSON.parse(line));
    } catch (error) {
        throw new Error('Cannot find input file');
    }
}

// Обробка та фільтрація даних для варіанту 4
function processData(records, queryParams) {
    const minPetalLength = queryParams.min_petal_length ? parseFloat(queryParams.min_petal_length) : null;
    const showVariety = queryParams.variety === 'true';

    // Фільтрація за довжиною пелюстки
    let filteredRecords = records;
    if (minPetalLength !== null) {
        filteredRecords = records.filter(record => record['petal.length'] > minPetalLength);
    }

    // Формування результату з потрібними полями
    return filteredRecords.map(record => {
        const flower = {
            petal_length: record['petal.length'],
            petal_width: record['petal.width']
        };

        // Додавання variety тільки якщо потрібно
        if (showVariety) {
            flower.variety = record.variety;
        }

        return flower;
    });
}

// Генерація XML
function generateXML(data) {
    const builder = new XMLBuilder({
        ignoreAttributes: false,
        format: true,
        suppressEmptyNode: true
    });

    return builder.build({ irises: { flower: data } });
}

// Створення HTTP сервера
const server = http.createServer(async (req, res) => {
    // Парсинг URL та параметрів запиту
    const url = new URL(req.url, `http://${req.headers.host}`);
    const queryParams = Object.fromEntries(url.searchParams);

    try {
        // Читання та обробка даних
        const records = await readJSONFile(options.input);
        const processedData = processData(records, queryParams);
        const xmlResponse = generateXML(processedData);

        // Відправлення відповіді
        res.writeHead(200, {
            'Content-Type': 'application/xml',
            'Access-Control-Allow-Origin': '*'
        });
        res.end(xmlResponse);

        console.log(`Оброблено запит: ${url.pathname}${url.search}`);
    } catch (error) {
        console.error('Помилка:', error.message);
        res.writeHead(500, { 'Content-Type': 'text/plain' });
        res.end(error.message);
    }
});

// Запуск сервера
server.listen(options.port, options.host, () => {
    console.log(`✅ Сервер запущено на http://${options.host}:${options.port}`);
    console.log(`📁 Використовується файл: ${options.input}`);
});

// Обробка помилок сервера
server.on('error', (error) => {
    console.error('❌ Помилка сервера:', error.message);
});