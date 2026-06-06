# Frontend — Conversor & Otimizador de Imagens
# `just` sem argumento inicia a interface (Vite + React Router).

# Recipe padrão: sobe o servidor de desenvolvimento.
default: dev

# Sobe o servidor de desenvolvimento.
dev:
    npm run dev

# Instala as dependências.
install:
    npm install

# Gera o build de produção.
build:
    npm run build

# Inicia o build de produção já compilado.
start:
    npm run start

# Verifica os tipos (TypeScript).
typecheck:
    npm run typecheck
