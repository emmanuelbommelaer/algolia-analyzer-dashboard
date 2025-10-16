# Algolia Analyzer Dashboard

AI-Powered Agent Studio Dashboard for analyzing and monitoring Algolia search performance.

## Features

- **Run Workflow**: Trigger Algolia Agent Studio workflows with a single click
- **Cron Scheduling**: Schedule automated workflow runs with cron expressions
- **Results & History**: View complete history of all workflow runs with detailed results
- **Data Persistence**: All data stored in localStorage for persistence across sessions
- **Export Functionality**: Export run history to JSON

## Setup

1. Install dependencies:
```bash
npm install
```

2. Run the development server:
```bash
npm run dev
```

3. Build for production:
```bash
npm run build
```

## Technologies

- React 18
- Vite
- AI SDK (@ai-sdk/react)
- Algolia Agent Studio

## Configuration

The Algolia Agent is configured in `src/App.jsx` with the following credentials:
- Application ID: Q6N17K5UHW
- Agent ID: 11ac05e5-5273-4264-8023-af45d6de863b

To use your own agent, update the configuration in the `useChat` hook.
