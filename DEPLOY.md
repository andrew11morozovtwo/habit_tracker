# Деплой на виртуальный сервер с nginx

Прототип полностью статический: серверу не нужны Node, база данных и обратный вызов. Ниже — пример для Ubuntu/Debian с nginx. Имя домена и пути замените на свои; секреты и токены в репозиторий не добавляйте.

## 1. Подготовьте сервер

```bash
sudo apt update
sudo apt install -y nginx
sudo systemctl enable --now nginx
```

Если на сервере уже есть сайт по умолчанию, его можно оставить — конфигурация ниже слушается на вашем `server_name`.

## 2. Загрузите файлы

На локальном компьютере (пример с `scp`; команду выполняйте только по своей команде):

```bash
scp -r ./tracker1 user@YOUR_SERVER:/tmp/habit-tracker-upload
```

На сервере:

```bash
sudo mkdir -p /var/www/habit-tracker
sudo cp -r /tmp/habit-tracker-upload/. /var/www/habit-tracker/
sudo chown -R www-data:www-data /var/www/habit-tracker
sudo find /var/www/habit-tracker -type d -exec chmod 755 {} \;
sudo find /var/www/habit-tracker -type f -exec chmod 644 {} \;
```

Проверьте, что на месте `index.html`, `styles.css`, `js/`, `assets/`.

## 3. Создайте конфиг nginx

```bash
sudo nano /etc/nginx/sites-available/habit-tracker
```

Содержимое (замените `example.com`):

```nginx
server {
    listen 80;
    listen [::]:80;

    server_name example.com www.example.com;

    root /var/www/habit-tracker;
    index index.html;

    charset utf-8;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location ~* \.(?:css|js|svg|png|jpg|jpeg|gif|webp|ico|json)$ {
        expires 7d;
        add_header Cache-Control "public";
        try_files $uri =404;
    }

    location = /tests.html {
        add_header Cache-Control "no-store";
    }
}
```

Hash-роутинг (`#/today` и т. д.) не требует серверных правил: браузер не отправляет часть после `#` на сервер. `try_files` оставлен как безопасный fallback.

## 4. Включите сайт

```bash
sudo ln -sf /etc/nginx/sites-available/habit-tracker /etc/nginx/sites-enabled/habit-tracker
sudo nginx -t
sudo systemctl reload nginx
```

Если включали новый сайт вместо `default`, уберите его симлинк:

```bash
sudo rm -f /etc/nginx/sites-enabled/default
sudo systemctl reload nginx
```

## 5. Проверьте деплой

```bash
curl -I http://example.com/
curl -s http://example.com/js/streaks.js | head -n 3
```

В браузере откройте `http://example.com/`, затем:

- `http://example.com/tests.html` — проверки логики;
- `http://example.com/#/today` — дашборд;
- `http://example.com/#/settings` — темы и навигация.

## 6. Обновление

Повторите шаг 2 с новой папкой файлов и перезагрузите nginx при изменении конфига. Сборка не требуется. Если браузер показывает старый код, обновите его с Ctrl+F5 (в конфиге для HTML не задан долгий кеш).

## 7. Данные после деплоя

Данные живут в `localStorage` каждого браузера, на сервере их нет. Сброс делается кнопкой **Настройки → Сбросить демо-данные** или удалением ключа `habit-tracker-prototype-v1` в браузере.

## Важно

Этот документ — инструкция, не выполнение деплоя. Ничего не публиковалось и не отправлялось на сервер без вашей команды.
