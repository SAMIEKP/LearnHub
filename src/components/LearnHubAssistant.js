import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IconHistory, IconMessageCircle, IconMinus, IconPlus, IconSend, IconTrash, IconX } from '@tabler/icons-react';
import { askLearnHubAssistant } from '../api/client';
import './LearnHubAssistant.css';

const GREETING = 'Hi! I’m the LearnHub Assistant. Ask me a simple question or ask about the resource you’re viewing.';
const contextField = (value) => (typeof value === 'string' ? value.slice(0, 200) : undefined);
const SUGGESTED_QUESTIONS = [
  'Explain a difficult topic',
  'Help me revise for an exam',
  'Find a useful resource',
];

const createGreeting = () => ({ id: 'greeting', role: 'assistant', content: GREETING, sources: [] });

function getBasicResponse(question) {
  const normalized = question.trim().toLowerCase().replace(/[.!?]+$/g, '').replace(/\s+/g, ' ');
  if (/^(hi|hello|hey|hiya|good morning|good afternoon|good evening)( there)?$/.test(normalized)) {
    return 'Hello! How can I help with your learning today?';
  }
  if (/^(what is your name|what's your name|whats your name|who are you)$/.test(normalized)) {
    return 'I’m the LearnHub Assistant, your study companion. You can ask me about learning topics, revision, or resources.';
  }
  if (/^(how are you|how are you doing)$/.test(normalized)) {
    return 'I’m doing well, thanks for asking! What would you like to learn about?';
  }
  if (/^(what can you do|how can you help|help)$/.test(normalized)) {
    return 'I can explain study topics, help you revise, and find useful learning resources. What are you working on?';
  }
  if (/^explain a difficult topic$/.test(normalized)) {
    return 'I can break a difficult topic into simple steps, give an example, and recap the key idea. Send me the topic or open a related LearnHub resource so I can tailor the explanation.';
  }
  if (/^help me revise for an exam$/.test(normalized)) {
    return 'A good revision routine is to choose one topic, recall what you know without notes, check what you missed, then practise with questions and review your mistakes. Tell me your subject and exam date and I can help make a focused plan.';
  }
  if (/^find a useful resource$/.test(normalized)) {
    return 'LearnHub has books for learning topics, notes for quick summaries, and past papers for practice. Tell me your subject and Form, and I can help you find the most relevant verified resource.';
  }
  if (/^(thank you|thanks|thx)$/.test(normalized)) {
    return 'You’re welcome!';
  }
  return null;
}

function readConversationHistory(storageKey) {
  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey) || '[]');
    return Array.isArray(stored)
      ? stored.filter((conversation) => (
        conversation && typeof conversation.id === 'string'
        && typeof conversation.title === 'string'
        && Array.isArray(conversation.messages)
      ))
      : [];
  } catch {
    return [];
  }
}

export default function LearnHubAssistant({ currentPage, resource, onOpenResource, userId = 'guest' }) {
  const historyStorageKey = `learnhub-assistant-history-${userId || 'guest'}`;
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [question, setQuestion] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [messages, setMessages] = useState([createGreeting()]);
  const [conversationOwnerId, setConversationOwnerId] = useState(userId);
  const [conversations, setConversations] = useState(() => readConversationHistory(historyStorageKey));
  const [activeConversationId, setActiveConversationId] = useState(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const launcherRef = useRef(null);
  const inputRef = useRef(null);
  const messagesEndRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(() => {
    if (conversationOwnerId !== userId) {
      abortRef.current?.abort();
      setIsOpen(false);
      setIsMinimized(false);
      setQuestion('');
      setIsLoading(false);
      setMessages([createGreeting()]);
      setConversations(readConversationHistory(historyStorageKey));
      setActiveConversationId(null);
      setIsHistoryOpen(false);
      setConversationOwnerId(userId);
      return;
    }
    window.localStorage.setItem(historyStorageKey, JSON.stringify(conversations));
  }, [conversationOwnerId, conversations, historyStorageKey, userId]);

  const resourceContext = useMemo(() => {
    if (!resource || !['resource', 'reader'].includes(currentPage)) return undefined;
    return {
      resource_id: resource.id ? contextField(String(resource.id)) : undefined,
      title: contextField(resource.title),
      subject: contextField(resource.subject || resource.meta?.split('·')[0]?.trim()),
      topic: contextField(resource.topic),
      resource_type: contextField(resource.resourceType || resource.type),
    };
  }, [currentPage, resource]);

  const closePanel = useCallback(() => {
    setIsOpen(false);
    launcherRef.current?.focus();
  }, []);

  useEffect(() => {
    if (isOpen && !isMinimized) inputRef.current?.focus();
  }, [isOpen, isMinimized]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  }, [messages, isLoading]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') closePanel();
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [closePanel, isOpen]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const sendQuestion = async (questionText = question) => {
    const text = questionText.trim();
    if (!text || isLoading) return;

    const previousMessages = messages.filter((message) => message.role !== 'error');
    const conversationId = activeConversationId || `chat-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const userMessage = {
      id: `student-${Date.now()}`,
      role: 'user',
      content: text,
      sources: [],
    };
    setActiveConversationId(conversationId);
    setMessages((current) => [...current, userMessage]);
    setConversations((current) => {
      const existing = current.find((conversation) => conversation.id === conversationId);
      return [{
        id: conversationId,
        title: existing?.title || text.slice(0, 72),
        updatedAt: new Date().toISOString(),
        messages: [...(existing?.messages || []), userMessage],
      }, ...current.filter((conversation) => conversation.id !== conversationId)];
    });
    setQuestion('');
    setIsLoading(true);

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const basicResponse = getBasicResponse(text);
      let response;
      if (basicResponse) {
        // Keep the thinking indicator visible briefly for instant, built-in replies.
        await new Promise((resolve) => setTimeout(resolve, 650));
        response = { answer: basicResponse, sources: [] };
      } else {
        response = await askLearnHubAssistant({
          question: text,
          context: resourceContext,
          history: previousMessages
            .filter((message) => ['user', 'assistant'].includes(message.role))
            .slice(-6)
            .map((message) => ({
              role: message.role === 'assistant' ? 'model' : 'user',
              content: message.content.slice(0, 1000),
            })),
        }, { signal: controller.signal });
      }
      if (controller.signal.aborted) return;
      if (typeof response?.answer !== 'string' || !Array.isArray(response.sources)) {
        throw new Error('The LearnHub Assistant returned an invalid response.');
      }
      const assistantMessage = {
        id: `assistant-${Date.now()}`,
        role: 'assistant',
        content: response.answer,
        sources: response.sources,
      };
      setMessages((current) => [...current, assistantMessage]);
      setConversations((current) => current.map((conversation) => (
        conversation.id === conversationId
          ? { ...conversation, updatedAt: new Date().toISOString(), messages: [...conversation.messages, assistantMessage] }
          : conversation
      )));
    } catch (error) {
      if (error.name === 'CanceledError' || error.name === 'AbortError' || controller.signal.aborted) return;
      const message = error.response?.data?.error
        || error.error
        || error.message
        || 'I couldn’t connect to the LearnHub Assistant. Please try again.';
      setQuestion(text);
      setMessages((current) => [...current, {
        id: `error-${Date.now()}`,
        role: 'error',
        content: message,
        sources: [],
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputKeyDown = (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      sendQuestion();
    }
  };

  const openSource = (source) => {
    onOpenResource(source);
    closePanel();
  };

  const startNewConversation = () => {
    abortRef.current?.abort();
    setIsLoading(false);
    setActiveConversationId(null);
    setMessages([createGreeting()]);
    setQuestion('');
    setIsHistoryOpen(false);
  };

  const openConversation = (conversation) => {
    abortRef.current?.abort();
    setIsLoading(false);
    setActiveConversationId(conversation.id);
    setMessages([createGreeting(), ...conversation.messages]);
    setQuestion('');
    setIsHistoryOpen(false);
  };

  const deleteConversation = (conversationId) => {
    setConversations((current) => current.filter((conversation) => conversation.id !== conversationId));
    if (activeConversationId === conversationId) startNewConversation();
  };

  const clearConversationHistory = () => {
    setConversations([]);
    abortRef.current?.abort();
    setIsLoading(false);
    setActiveConversationId(null);
    setMessages([createGreeting()]);
    setQuestion('');
  };

  return (
    <div
      className={`learnhub-assistant${currentPage === 'reader' ? ' is-reading' : ''}`}
      onClick={(event) => event.stopPropagation()}
    >
      {isOpen && (
        <section
          className={`learnhub-assistant-panel${isMinimized ? ' is-minimized' : ''}`}
          role="dialog"
          aria-label="LearnHub Assistant chat"
          aria-modal="false"
        >
          <header className="learnhub-assistant-header">
            <div className="learnhub-assistant-identity">
              <span className="learnhub-assistant-mark" aria-hidden="true">
                <img src={`${process.env.PUBLIC_URL}/web-app-manifest-192x192.png`} alt="" />
              </span>
              <span>
                <strong>LearnHub Assistant</strong>
                {!isMinimized && <small>Your study companion</small>}
              </span>
            </div>
            <div className="learnhub-assistant-controls">
              {!isMinimized && (
                <>
                  <button type="button" aria-label="New conversation" title="New conversation" onClick={startNewConversation}>
                    <IconPlus size={17} />
                  </button>
                  <button type="button" aria-label="Chat history" title="Chat history" onClick={() => setIsHistoryOpen((open) => !open)}>
                    <IconHistory size={17} />
                  </button>
                </>
              )}
              {!isMinimized && (
                <button
                  type="button"
                  aria-label="Minimize assistant"
                  title="Minimize"
                  onClick={() => setIsMinimized(true)}
                >
                  <IconMinus size={17} />
                </button>
              )}
              {isMinimized && (
                <button
                  type="button"
                  aria-label="Expand assistant"
                  title="Expand"
                  onClick={() => setIsMinimized(false)}
                >
                  <IconMessageCircle size={17} />
                </button>
              )}
              <button
                type="button"
                aria-label="Close assistant"
                title="Close"
                onClick={closePanel}
              >
                <IconX size={17} />
              </button>
            </div>
          </header>

          {!isMinimized && (
            <>
              {isHistoryOpen ? (
                <div className="learnhub-assistant-history" aria-label="Chat history">
                  <div className="learnhub-assistant-history-heading">
                    <strong>Previous conversations</strong>
                    {conversations.length > 0 && <button type="button" onClick={clearConversationHistory}>Clear all</button>}
                  </div>
                  {conversations.length ? conversations.map((conversation) => (
                    <div className="learnhub-assistant-history-item" key={conversation.id}>
                      <button type="button" className="learnhub-assistant-history-open" aria-label={`Open conversation: ${conversation.title}`} onClick={() => openConversation(conversation)}>
                        <strong>{conversation.title}</strong>
                        <small>{conversation.messages.filter((message) => message.role === 'user').length} question{conversation.messages.filter((message) => message.role === 'user').length === 1 ? '' : 's'}</small>
                        {conversation.messages.filter((message) => message.role === 'assistant').at(-1)?.content && (
                          <span className="learnhub-assistant-history-answer">
                            {conversation.messages.filter((message) => message.role === 'assistant').at(-1).content}
                          </span>
                        )}
                      </button>
                      <button type="button" className="learnhub-assistant-history-delete" aria-label={`Delete conversation: ${conversation.title}`} onClick={() => deleteConversation(conversation.id)}>
                        <IconTrash size={15} />
                      </button>
                    </div>
                  )) : <p className="learnhub-assistant-history-empty">Your previous conversations will appear here.</p>}
                </div>
              ) : <div className="learnhub-assistant-messages" role="log" aria-live="polite" aria-relevant="additions text">
                {messages.map((message) => (
                  <div key={message.id} className={`learnhub-assistant-message-row is-${message.role}`}>
                    {message.role === 'assistant' && (
                      <img
                        className="learnhub-assistant-message-avatar"
                        src={`${process.env.PUBLIC_URL}/web-app-manifest-192x192.png`}
                        alt="Learn Hub assistant"
                      />
                    )}
                    <article className={`learnhub-assistant-message is-${message.role}`}>
                      <p>{message.content}</p>
                      {message.sources?.length > 0 && (
                        <div className="learnhub-assistant-sources">
                          <span>References</span>
                          {message.sources.map((source, index) => {
                            const sourceContent = (
                              <>
                                {source.citation_numbers?.length > 0 && (
                                  <span className="learnhub-assistant-citation-number">
                                    {source.citation_numbers.map((number) => `[${number}]`).join(' ')}
                                  </span>
                                )}
                                {source.title}
                                <small>
                                  {source.url
                                    ? 'Web source'
                                    : source.page_reference
                                      ? `Page: ${source.page_reference}`
                                      : `Section: ${source.section_reference || source.topic || 'Not listed in this resource'}`}
                                </small>
                              </>
                            );
                            return source.url ? (
                              <a
                                key={source.url}
                                href={source.url}
                                target="_blank"
                                rel="noreferrer"
                                aria-label={`Open web reference: ${source.title}`}
                              >
                                {sourceContent}
                              </a>
                            ) : (
                              <button
                                key={source.resource_id || `${source.title}-${index}`}
                                type="button"
                                aria-label={`Open reference: ${source.title}`}
                                onClick={() => openSource(source)}
                              >
                                {sourceContent}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </article>
                  </div>
                ))}
                {messages.length === 1 && !isLoading && (
                  <div className="learnhub-assistant-suggestions" aria-label="Suggested questions">
                    <span>Try asking</span>
                    {SUGGESTED_QUESTIONS.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => sendQuestion(suggestion)}
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
                {isLoading && (
                  <div className="learnhub-assistant-message-row is-assistant">
                    <img
                      className="learnhub-assistant-message-avatar"
                      src={`${process.env.PUBLIC_URL}/web-app-manifest-192x192.png`}
                      alt=""
                    />
                    <div className="learnhub-assistant-loading" role="status">
                      <span /><span /><span />
                      <span className="visually-hidden">LearnHub Assistant is preparing an answer</span>
                    </div>
                  </div>
                )}
                <div ref={messagesEndRef} />
              </div>}

              <form
                className="learnhub-assistant-compose"
                onSubmit={(event) => { event.preventDefault(); sendQuestion(); }}
              >
                <label className="visually-hidden" htmlFor="learnhub-assistant-question">Ask a question</label>
                <textarea
                  id="learnhub-assistant-question"
                  ref={inputRef}
                  rows="1"
                  value={question}
                  onChange={(event) => setQuestion(event.target.value)}
                  onKeyDown={handleInputKeyDown}
                  placeholder="Ask a question..."
                  maxLength="1000"
                  disabled={isLoading}
                />
                <button
                  type="submit"
                  aria-label="Send question"
                  disabled={!question.trim() || isLoading}
                >
                  <IconSend size={18} />
                </button>
              </form>
              <p className="learnhub-assistant-note">A study aid—not a replacement for your teacher.</p>
            </>
          )}
        </section>
      )}

      <button
        type="button"
        className="learnhub-assistant-launcher"
        ref={launcherRef}
        aria-label={isOpen ? 'Close Ask LearnHub' : 'Ask LearnHub'}
        aria-expanded={isOpen}
        onClick={() => {
          if (isOpen) closePanel();
          else {
            setIsMinimized(false);
            setIsOpen(true);
          }
        }}
      >
        {isOpen ? <IconX size={23} /> : <IconMessageCircle size={24} />}
        <span className="learnhub-assistant-tooltip" role="tooltip">Ask LearnHub</span>
      </button>
    </div>
  );
}
