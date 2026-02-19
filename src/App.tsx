/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { 
  Plus, 
  Trash2, 
  CheckCircle2, 
  Circle, 
  ShoppingCart, 
  ListTodo, 
  Sparkles, 
  Calendar,
  ChevronRight,
  X,
  Loader2
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { format } from 'date-fns';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { GoogleGenAI, Type } from "@google/genai";

// Utility for tailwind classes
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Types
interface Item {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
  priority?: 'low' | 'medium' | 'high';
  quantity?: string;
}

interface AppState {
  tasks: Item[];
  groceries: Item[];
}

const INITIAL_STATE: AppState = {
  tasks: [],
  groceries: [],
};

export default function App() {
  const [state, setState] = useState<AppState>(() => {
    const saved = localStorage.getItem('daily-flow-state');
    return saved ? JSON.parse(saved) : INITIAL_STATE;
  });
  
  const [inputValue, setInputValue] = useState('');
  const [isAiProcessing, setIsAiProcessing] = useState(false);
  const [isSuggesting, setIsSuggesting] = useState(false);
  const [activeTab, setActiveTab] = useState<'all' | 'tasks' | 'groceries'>('all');
  
  const inputRef = useRef<HTMLInputElement>(null);

  // Persistence
  useEffect(() => {
    localStorage.setItem('daily-flow-state', JSON.stringify(state));
  }, [state]);

  // AI Smart Add
  const handleSmartAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputValue.trim()) return;

    const text = inputValue.trim();
    setInputValue('');
    
    setIsAiProcessing(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Categorize the following input into "tasks" or "groceries". 
        Input: "${text}"
        Return a JSON array of objects with:
        - "text": the item name
        - "category": "tasks" or "groceries"
        - "priority": (optional, only for tasks) "low", "medium", or "high"
        - "quantity": (optional, only for groceries) e.g. "2 packs", "1kg"
        
        Example: "buy 2 milk and finish urgent report" -> [
          {"text": "milk", "category": "groceries", "quantity": "2"}, 
          {"text": "finish report", "category": "tasks", "priority": "high"}
        ]`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING },
                category: { type: Type.STRING, enum: ["tasks", "groceries"] },
                priority: { type: Type.STRING, enum: ["low", "medium", "high"] },
                quantity: { type: Type.STRING }
              },
              required: ["text", "category"]
            }
          }
        }
      });

      const results = JSON.parse(response.text || "[]");
      
      setState(prev => {
        const newState = { ...prev };
        results.forEach((res: any) => {
          const newItem: Item = {
            id: Math.random().toString(36).substring(2, 9),
            text: res.text,
            completed: false,
            createdAt: Date.now(),
            priority: res.priority,
            quantity: res.quantity,
          };
          if (res.category === 'tasks') {
            newState.tasks = [newItem, ...newState.tasks];
          } else {
            newState.groceries = [newItem, ...newState.groceries];
          }
        });
        return newState;
      });
    } catch (error) {
      console.error("AI processing failed", error);
      const newItem: Item = {
        id: Math.random().toString(36).substring(2, 9),
        text,
        completed: false,
        createdAt: Date.now(),
      };
      setState(prev => ({ ...prev, tasks: [newItem, ...prev.tasks] }));
    } finally {
      setIsAiProcessing(false);
    }
  };

  const handleSuggest = async () => {
    if (isSuggesting) return;
    setIsSuggesting(true);
    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const currentTasks = state.tasks.map(t => t.text).join(', ');
      const currentGroceries = state.groceries.map(g => g.text).join(', ');
      
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: `Based on the current lists, suggest 3 more items (tasks or groceries) that the user might have forgotten.
        Current Tasks: ${currentTasks || 'None'}
        Current Groceries: ${currentGroceries || 'None'}
        
        Return a JSON array of objects with "text" and "category" ("tasks" or "groceries").`,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                text: { type: Type.STRING },
                category: { type: Type.STRING, enum: ["tasks", "groceries"] }
              },
              required: ["text", "category"]
            }
          }
        }
      });

      const suggestions = JSON.parse(response.text || "[]");
      setState(prev => {
        const newState = { ...prev };
        suggestions.forEach((res: any) => {
          const newItem: Item = {
            id: Math.random().toString(36).substring(2, 9),
            text: `(Suggested) ${res.text}`,
            completed: false,
            createdAt: Date.now(),
          };
          if (res.category === 'tasks') {
            newState.tasks = [...newState.tasks, newItem];
          } else {
            newState.groceries = [...newState.groceries, newItem];
          }
        });
        return newState;
      });
    } catch (error) {
      console.error("Suggestions failed", error);
    } finally {
      setIsSuggesting(false);
    }
  };

  const toggleItem = (category: 'tasks' | 'groceries', id: string) => {
    setState(prev => ({
      ...prev,
      [category]: prev[category].map(item => 
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    }));
  };

  const deleteItem = (category: 'tasks' | 'groceries', id: string) => {
    setState(prev => ({
      ...prev,
      [category]: prev[category].filter(item => item.id !== id)
    }));
  };

  const clearCompleted = (category: 'tasks' | 'groceries') => {
    setState(prev => ({
      ...prev,
      [category]: prev[category].filter(item => !item.completed)
    }));
  };

  const copyToClipboard = () => {
    const text = `Daily Flow - ${format(new Date(), 'MMM do')}\n\n` +
      `TASKS:\n${state.tasks.map(t => `${t.completed ? '[x]' : '[ ]'} ${t.text}`).join('\n')}\n\n` +
      `GROCERIES:\n${state.groceries.map(g => `${g.completed ? '[x]' : '[ ]'} ${g.text}${g.quantity ? ` (${g.quantity})` : ''}`).join('\n')}`;
    navigator.clipboard.writeText(text);
    alert('List copied to clipboard!');
  };

  const ListSection = ({ 
    title, 
    items, 
    category, 
    icon: Icon 
  }: { 
    title: string; 
    items: Item[]; 
    category: 'tasks' | 'groceries';
    icon: any;
  }) => (
    <div className="flex flex-col h-full bg-white rounded-3xl shadow-sm border border-black/5 overflow-hidden">
      <div className="p-6 border-bottom border-black/5 flex items-center justify-between bg-zinc-50/50">
        <div className="flex items-center gap-3">
          <div className={cn(
            "p-2 rounded-xl",
            category === 'tasks' ? "bg-indigo-50 text-indigo-600" : "bg-emerald-50 text-emerald-600"
          )}>
            <Icon size={20} />
          </div>
          <h2 className="text-lg font-semibold text-zinc-900">{title}</h2>
          <span className="text-xs font-medium px-2 py-0.5 bg-zinc-100 text-zinc-500 rounded-full">
            {items.length}
          </span>
        </div>
        <div className="flex items-center gap-3">
          {items.some(i => i.completed) && (
            <button 
              onClick={() => clearCompleted(category)}
              className="text-xs text-zinc-400 hover:text-zinc-600 transition-colors"
            >
              Clear completed
            </button>
          )}
        </div>
      </div>
      
      <div className="flex-1 overflow-y-auto p-4 space-y-2 custom-scrollbar">
        <AnimatePresence initial={false}>
          {items.length === 0 ? (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              className="flex flex-col items-center justify-center h-40 text-zinc-300"
            >
              <Icon size={40} strokeWidth={1} className="mb-2 opacity-20" />
              <p className="text-sm">No {category} yet</p>
            </motion.div>
          ) : (
            items.map((item) => (
              <motion.div
                key={item.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={cn(
                  "group flex items-center gap-3 p-3 rounded-2xl transition-all duration-200",
                  item.completed ? "bg-zinc-50 opacity-60" : "bg-white hover:bg-zinc-50 border border-transparent hover:border-zinc-100 shadow-sm hover:shadow-md"
                )}
              >
                <button 
                  onClick={() => toggleItem(category, item.id)}
                  className={cn(
                    "transition-colors",
                    item.completed ? "text-emerald-500" : "text-zinc-300 hover:text-zinc-400"
                  )}
                >
                  {item.completed ? <CheckCircle2 size={20} /> : <Circle size={20} />}
                </button>
                <div className="flex-1 flex flex-col">
                  <div className="flex items-center gap-2">
                    <span className={cn(
                      "text-sm transition-all",
                      item.completed ? "line-through text-zinc-400" : "text-zinc-700 font-medium"
                    )}>
                      {item.text}
                    </span>
                    {item.quantity && (
                      <span className="text-[10px] px-1.5 py-0.5 bg-emerald-50 text-emerald-600 rounded font-bold uppercase">
                        {item.quantity}
                      </span>
                    )}
                    {item.priority && !item.completed && (
                      <span className={cn(
                        "text-[10px] px-1.5 py-0.5 rounded font-bold uppercase",
                        item.priority === 'high' ? "bg-red-50 text-red-600" : 
                        item.priority === 'medium' ? "bg-orange-50 text-orange-600" : 
                        "bg-blue-50 text-blue-600"
                      )}>
                        {item.priority}
                      </span>
                    )}
                  </div>
                </div>
                <button 
                  onClick={() => deleteItem(category, item.id)}
                  className="opacity-0 group-hover:opacity-100 p-1.5 text-zinc-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                >
                  <Trash2 size={16} />
                </button>
              </motion.div>
            ))
          )}
        </AnimatePresence>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-zinc-900 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      {/* Header */}
      <header className="max-w-6xl mx-auto px-6 pt-12 pb-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center text-white shadow-lg shadow-indigo-200">
                <Sparkles size={18} fill="currentColor" />
              </div>
              <span className="text-xs font-bold tracking-widest uppercase text-zinc-400">Daily Flow</span>
            </div>
            <h1 className="text-4xl font-bold tracking-tight text-zinc-900">
              {format(new Date(), 'EEEE, MMMM do')}
            </h1>
            <p className="text-zinc-500 mt-1">Stay organized, one step at a time.</p>
          </div>
          
          <div className="flex flex-col md:flex-row items-center gap-4">
            <div className="flex bg-white p-1 rounded-2xl shadow-sm border border-black/5">
              {(['all', 'tasks', 'groceries'] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={cn(
                    "px-4 py-2 rounded-xl text-sm font-medium transition-all capitalize",
                    activeTab === tab 
                      ? "bg-zinc-900 text-white shadow-md" 
                      : "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-50"
                  )}
                >
                  {tab}
                </button>
              ))}
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={handleSuggest}
                disabled={isSuggesting}
                className="p-2 bg-white border border-black/5 rounded-xl text-zinc-500 hover:text-indigo-600 hover:border-indigo-100 transition-all shadow-sm flex items-center gap-2 text-sm font-medium disabled:opacity-50"
                title="AI Suggestions"
              >
                {isSuggesting ? <Loader2 size={18} className="animate-spin" /> : <Sparkles size={18} />}
                <span className="hidden sm:inline">Suggest</span>
              </button>
              <button
                onClick={copyToClipboard}
                className="p-2 bg-white border border-black/5 rounded-xl text-zinc-500 hover:text-zinc-900 transition-all shadow-sm flex items-center gap-2 text-sm font-medium"
                title="Copy to Clipboard"
              >
                <Plus size={18} className="rotate-45" />
                <span className="hidden sm:inline">Share</span>
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Input */}
      <section className="max-w-6xl mx-auto px-6 mb-12">
        <form 
          onSubmit={handleSmartAdd}
          className="relative group"
        >
          <div className="absolute inset-y-0 left-5 flex items-center pointer-events-none">
            {isAiProcessing ? (
              <Loader2 size={20} className="text-indigo-500 animate-spin" />
            ) : (
              <Plus size={20} className="text-zinc-400 group-focus-within:text-indigo-500 transition-colors" />
            )}
          </div>
          <input
            ref={inputRef}
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Add anything... (e.g. 'Buy milk and call the dentist')"
            className="w-full bg-white border border-black/5 rounded-3xl py-5 pl-14 pr-32 text-lg shadow-sm focus:outline-none focus:ring-4 focus:ring-indigo-500/10 focus:border-indigo-500/20 transition-all placeholder:text-zinc-300"
          />
          <div className="absolute inset-y-2 right-2 flex items-center gap-2">
            {inputValue && (
              <button 
                type="button"
                onClick={() => setInputValue('')}
                className="p-2 text-zinc-300 hover:text-zinc-500 transition-colors"
              >
                <X size={20} />
              </button>
            )}
            <button
              type="submit"
              disabled={!inputValue.trim() || isAiProcessing}
              className="bg-zinc-900 text-white px-6 py-3 rounded-2xl text-sm font-semibold hover:bg-zinc-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center gap-2 shadow-lg shadow-zinc-200"
            >
              {isAiProcessing ? 'Sorting...' : 'Add Item'}
              {!isAiProcessing && <ChevronRight size={16} />}
            </button>
          </div>
        </form>
        <div className="mt-3 flex items-center gap-2 px-4">
          <Sparkles size={14} className="text-indigo-500" />
          <p className="text-xs text-zinc-400">
            AI will automatically sort tasks and groceries for you.
          </p>
        </div>
      </section>

      {/* Lists Grid */}
      <main className="max-w-6xl mx-auto px-6 pb-20">
        <div className={cn(
          "grid gap-8 transition-all duration-500",
          activeTab === 'all' ? "grid-cols-1 md:grid-cols-2" : "grid-cols-1"
        )}>
          {(activeTab === 'all' || activeTab === 'tasks') && (
            <ListSection 
              title="Daily Tasks" 
              items={state.tasks} 
              category="tasks" 
              icon={ListTodo} 
            />
          )}
          {(activeTab === 'all' || activeTab === 'groceries') && (
            <ListSection 
              title="Grocery List" 
              items={state.groceries} 
              category="groceries" 
              icon={ShoppingCart} 
            />
          )}
        </div>
      </main>

      {/* Footer / Stats */}
      <footer className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-md border-t border-black/5 py-4 px-6 z-10">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-indigo-500" />
              <span className="text-xs font-medium text-zinc-500">
                {state.tasks.filter(t => !t.completed).length} tasks left
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full bg-emerald-500" />
              <span className="text-xs font-medium text-zinc-500">
                {state.groceries.filter(g => !g.completed).length} items to buy
              </span>
            </div>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-zinc-300">
            <Calendar size={14} />
            <span className="text-[10px] font-bold uppercase tracking-widest">
              Productivity Engine v1.0
            </span>
          </div>
        </div>
      </footer>

      <style>{`
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #E4E4E7;
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #D4D4D8;
        }
      `}</style>
    </div>
  );
}
