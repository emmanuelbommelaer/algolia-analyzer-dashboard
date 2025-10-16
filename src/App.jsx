import { useState, useEffect } from 'react';
import { useChat } from '@ai-sdk/react';
import { DefaultChatTransport } from 'ai';
import './App.css';

function App() {
  const [history, setHistory] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [showCronModal, setShowCronModal] = useState(false);
  const [cronExpression, setCronExpression] = useState('*/15 * * * *');
  const [cronDescription, setCronDescription] = useState('');
  const [cronEnabled, setCronEnabled] = useState(true);
  const [isRunning, setIsRunning] = useState(false);

  // Initialize Algolia Agent chat
  const { messages, append, isLoading, error } = useChat({
    transport: new DefaultChatTransport({
      api: 'https://q6n17k5uhw.algolia.net/agent-studio/1/agents/11ac05e5-5273-4264-8023-af45d6de863b/completions?compatibilityMode=ai-sdk-5',
      headers: {
        'x-algolia-application-id': 'Q6N17K5UHW',
        'x-algolia-api-key': 'bbad42290702c4f5d93599077b6c4370',
      },
    }),
    async onToolCall() {
      // Handle client-side tools if configured
    },
  });

  // Load data from localStorage on mount
  useEffect(() => {
    const storedHistory = localStorage.getItem('algolia-analyzer-history');
    const storedSchedules = localStorage.getItem('algolia-analyzer-schedules');

    if (storedHistory) {
      setHistory(JSON.parse(storedHistory));
    }
    if (storedSchedules) {
      setSchedules(JSON.parse(storedSchedules));
    }
  }, []);

  // Save history to localStorage whenever it changes
  useEffect(() => {
    localStorage.setItem('algolia-analyzer-history', JSON.stringify(history));
  }, [history]);

  // Save schedules to localStorage whenever they change
  useEffect(() => {
    localStorage.setItem('algolia-analyzer-schedules', JSON.stringify(schedules));
  }, [schedules]);

  // Check schedules every minute
  useEffect(() => {
    const interval = setInterval(() => {
      checkSchedules();
    }, 60000);

    return () => clearInterval(interval);
  }, [schedules]);

  // Monitor agent responses and update history
  useEffect(() => {
    if (messages.length > 0 && isRunning) {
      const lastMessage = messages[messages.length - 1];

      // Only process assistant messages
      if (lastMessage.role === 'assistant' && !isLoading) {
        // Find the running entry in history
        const runningEntry = history.find(h => h.status === 'running');

        if (runningEntry) {
          const endTime = new Date();
          const startTime = new Date(runningEntry.timestamp);
          const duration = endTime - startTime;

          // Update the entry with results
          setHistory(prevHistory =>
            prevHistory.map(h =>
              h.id === runningEntry.id
                ? {
                    ...h,
                    status: error ? 'error' : 'success',
                    result: error ? error.message : lastMessage.content,
                    duration,
                    completedAt: endTime.toISOString(),
                  }
                : h
            )
          );

          setIsRunning(false);
        }
      }
    }
  }, [messages, isLoading, error]);

  const runWorkflow = async (isScheduled = false) => {
    if (isLoading) return;

    const runId = Date.now();
    const startTime = new Date();

    setIsRunning(true);

    // Add running entry to history
    const historyEntry = {
      id: runId,
      timestamp: startTime.toISOString(),
      status: 'running',
      type: isScheduled ? 'scheduled' : 'manual',
      result: null,
      duration: null,
    };

    setHistory(prev => [historyEntry, ...prev]);

    try {
      // Trigger the Algolia Agent with "go" prompt
      await append({
        role: 'user',
        content: 'go',
      });
    } catch (err) {
      // Handle error
      const endTime = new Date();
      const duration = endTime - startTime;

      setHistory(prevHistory =>
        prevHistory.map(h =>
          h.id === runId
            ? {
                ...h,
                status: 'error',
                result: err.message || 'Failed to execute workflow',
                duration,
                completedAt: endTime.toISOString(),
              }
            : h
        )
      );

      setIsRunning(false);
    }
  };

  const calculateNextRun = (expression) => {
    const now = new Date();
    const parts = expression.split(' ');

    if (expression.startsWith('*/')) {
      const minutes = parseInt(expression.split(' ')[0].replace('*/', ''));
      const nextRun = new Date(now.getTime() + minutes * 60000);
      return nextRun.toISOString();
    }

    return new Date(now.getTime() + 3600000).toISOString();
  };

  const checkSchedules = () => {
    const now = new Date();

    schedules.forEach(schedule => {
      if (!schedule.enabled) return;

      const nextRun = new Date(schedule.nextRun);

      if (now >= nextRun) {
        console.log(`Running scheduled task: ${schedule.description}`);
        runWorkflow(true);

        setSchedules(prev =>
          prev.map(s =>
            s.id === schedule.id
              ? {
                  ...s,
                  lastRun: now.toISOString(),
                  nextRun: calculateNextRun(s.expression),
                }
              : s
          )
        );
      }
    });
  };

  const saveCronSchedule = () => {
    if (!cronExpression.trim()) {
      alert('Please enter a cron expression');
      return;
    }

    const schedule = {
      id: Date.now(),
      expression: cronExpression,
      description: cronDescription || 'Untitled Schedule',
      enabled: cronEnabled,
      createdAt: new Date().toISOString(),
      lastRun: null,
      nextRun: calculateNextRun(cronExpression),
    };

    setSchedules(prev => [...prev, schedule]);
    setShowCronModal(false);
    setCronExpression('*/15 * * * *');
    setCronDescription('');
    setCronEnabled(true);
  };

  const toggleSchedule = (scheduleId) => {
    setSchedules(prev =>
      prev.map(s =>
        s.id === scheduleId
          ? {
              ...s,
              enabled: !s.enabled,
              nextRun: !s.enabled ? calculateNextRun(s.expression) : s.nextRun,
            }
          : s
      )
    );
  };

  const deleteSchedule = (scheduleId) => {
    if (confirm('Are you sure you want to delete this schedule?')) {
      setSchedules(prev => prev.filter(s => s.id !== scheduleId));
    }
  };

  const clearHistory = () => {
    if (confirm('Are you sure you want to clear all history?')) {
      setHistory([]);
    }
  };

  const exportHistory = () => {
    const dataStr = JSON.stringify(history, null, 2);
    const dataBlob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(dataBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `algolia-analyzer-history-${Date.now()}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const formatResult = (entry) => {
    if (entry.status === 'running') {
      return 'Workflow is currently running...';
    }

    if (entry.status === 'error') {
      return `Error: ${entry.result}`;
    }

    return entry.result || 'No result';
  };

  return (
    <div className="container">
      {/* Header Section */}
      <header className="header">
        <h1 className="title">Algolia Analyzer</h1>
        <p className="subtitle">AI-Powered Agent Studio Dashboard</p>
      </header>

      {/* Action Buttons Section */}
      <section className="actions">
        <button
          onClick={() => runWorkflow(false)}
          disabled={isLoading}
          className="btn btn-primary"
        >
          <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <polygon points="5 3 19 12 5 21 5 3"></polygon>
          </svg>
          {isLoading ? 'Running...' : 'Run Workflow'}
        </button>
        <button onClick={() => setShowCronModal(true)} className="btn btn-secondary">
          <svg className="btn-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="10"></circle>
            <polyline points="12 6 12 12 16 14"></polyline>
          </svg>
          Setup Cron
        </button>
      </section>

      {/* Status Section */}
      {isLoading && (
        <section className="status">
          <div className="status-content">
            <div className="spinner"></div>
            <p id="statusMessage">Running workflow...</p>
          </div>
        </section>
      )}

      {/* Cron Setup Modal */}
      {showCronModal && (
        <div className="modal show">
          <div className="modal-content">
            <div className="modal-header">
              <h2>Setup Cron Schedule</h2>
              <span className="close" onClick={() => setShowCronModal(false)}>&times;</span>
            </div>
            <div className="modal-body">
              <div className="form-group">
                <label htmlFor="cronExpression">Cron Expression:</label>
                <input
                  type="text"
                  id="cronExpression"
                  value={cronExpression}
                  onChange={(e) => setCronExpression(e.target.value)}
                  placeholder="*/15 * * * *"
                />
                <small className="help-text">Example: */15 * * * * (every 15 minutes)</small>
              </div>
              <div className="form-group">
                <label htmlFor="cronDescription">Description:</label>
                <input
                  type="text"
                  id="cronDescription"
                  value={cronDescription}
                  onChange={(e) => setCronDescription(e.target.value)}
                  placeholder="Daily analysis at 9 AM"
                />
              </div>
              <div className="form-group checkbox-group">
                <label>
                  <input
                    type="checkbox"
                    checked={cronEnabled}
                    onChange={(e) => setCronEnabled(e.target.checked)}
                  />
                  <span>Enabled</span>
                </label>
              </div>
            </div>
            <div className="modal-footer">
              <button onClick={saveCronSchedule} className="btn btn-primary">
                Save Schedule
              </button>
              <button onClick={() => setShowCronModal(false)} className="btn btn-secondary">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Schedules Section */}
      {schedules.length > 0 && (
        <section className="schedules">
          <h2 className="section-title">Active Schedules</h2>
          <div className="schedules-list">
            {schedules.map(schedule => {
              const nextRunDate = new Date(schedule.nextRun);
              const lastRunDate = schedule.lastRun ? new Date(schedule.lastRun) : null;

              return (
                <div key={schedule.id} className="schedule-item">
                  <div className="schedule-info">
                    <div className="schedule-expression">{schedule.expression}</div>
                    <div className="schedule-description">{schedule.description}</div>
                    <div className="schedule-description">
                      Next run: {nextRunDate.toLocaleString()}
                      {lastRunDate && ` | Last run: ${lastRunDate.toLocaleString()}`}
                    </div>
                  </div>
                  <div className="schedule-actions">
                    <button
                      className={`schedule-toggle ${schedule.enabled ? 'active' : 'inactive'}`}
                      onClick={() => toggleSchedule(schedule.id)}
                    >
                      {schedule.enabled ? 'Enabled' : 'Disabled'}
                    </button>
                    <button
                      className="schedule-delete"
                      onClick={() => deleteSchedule(schedule.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Results & History Section */}
      <section className="history">
        <h2 className="section-title">Results & History</h2>
        <div className="history-controls">
          <button onClick={clearHistory} className="btn btn-small">
            Clear History
          </button>
          <button onClick={exportHistory} className="btn btn-small">
            Export
          </button>
        </div>
        <div className="history-list">
          {history.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📊</div>
              <div className="empty-state-text">
                No runs yet. Click "Run Workflow" to get started!
              </div>
            </div>
          ) : (
            history.map(entry => {
              const timestamp = new Date(entry.timestamp).toLocaleString();
              const durationText = entry.duration
                ? `Duration: ${(entry.duration / 1000).toFixed(2)}s`
                : '';

              return (
                <div key={entry.id} className={`history-item ${entry.status}`}>
                  <div className="history-header">
                    <div>
                      <div className="history-title">
                        {entry.type === 'scheduled' ? '🕐' : '▶️'}
                        {entry.type === 'scheduled' ? 'Scheduled Run' : 'Manual Run'}
                      </div>
                      <div className="history-timestamp">{timestamp}</div>
                    </div>
                    <span className={`history-status ${entry.status}`}>
                      {entry.status === 'running' && '⚡ Running'}
                      {entry.status === 'success' && '✓ Success'}
                      {entry.status === 'error' && '✗ Error'}
                    </span>
                  </div>
                  <div className="history-result">{formatResult(entry)}</div>
                  {durationText && <div className="history-duration">{durationText}</div>}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
}

export default App;
