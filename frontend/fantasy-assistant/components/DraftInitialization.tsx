'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { DraftConfig } from '../app/types';

export default function DraftInitialization() {
  const router = useRouter();
  const [draftConfig, setDraftConfig] = useState<DraftConfig>(() => {
    // Try to load from localStorage
    if (typeof window !== 'undefined') {
      try {
        const saved = localStorage.getItem('draftConfig');
        if (saved) return JSON.parse(saved);
      } catch {}
    }
    return {
      numTeams: 4,
      myPickNum: 1,
      draftType: 'Snake',
      draftMode: 'Live'
    };
  });

  const handleStartDraft = () => {
    // Save config to localStorage
    if (typeof window !== 'undefined') {
      localStorage.setItem('draftConfig', JSON.stringify(draftConfig));
    }
    // Navigate to draft assistant
    router.push('/draft-assistant');
  };

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">      
      <div className="p-6">
        {/* Draft Setup */}
        <div className="mb-6">
          <h2 className="text-base font-semibold text-slate-900 mb-4">Setup</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Number of Teams
              </label>
              <input
                type="number"
                min={2}
                max={16}
                value={draftConfig.numTeams}
                onChange={(e) =>
                  setDraftConfig((prev) => ({ ...prev, numTeams: parseInt(e.target.value) || 4 }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                My Pick Number
              </label>
              <input
                type="number"
                min={1}
                max={draftConfig.numTeams}
                value={draftConfig.myPickNum}
                onChange={(e) =>
                  setDraftConfig((prev) => ({ ...prev, myPickNum: parseInt(e.target.value) || 1 }))
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
              />
            </div>
            
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Draft Type
              </label>
              <select
                value={draftConfig.draftType}
                onChange={(e) => setDraftConfig((prev) => ({ ...prev, draftType: e.target.value as 'Snake' | 'Linear' }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
              >
                <option value="Snake">Snake</option>
                <option value="Linear">Linear</option>
              </select>
            </div>
            
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-2">
                Draft Mode
              </label>
              <select
                value={draftConfig.draftMode}
                onChange={(e) => setDraftConfig((prev) => ({ ...prev, draftMode: e.target.value as 'Live' | 'Mock' }))}
                className="w-full px-3 py-2 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-slate-900"
              >
                <option value="Live">Live Draft Assistant</option>
                <option value="Mock">Mock Draft</option>
              </select>
            </div>
          </div>
        </div>

        {/* Start Button */}
        <div className="flex flex-col sm:flex-row justify-between items-center gap-4 pt-4 border-t border-slate-200">
          <div className="text-sm text-slate-600">
            <span className="font-medium">Settings:</span> Configure your draft preferences
          </div>
          <button
            onClick={handleStartDraft}
            className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 text-sm font-medium transition-colors"
          >
            Start Draft
          </button>
        </div>
      </div>
    </div>
  );
}

