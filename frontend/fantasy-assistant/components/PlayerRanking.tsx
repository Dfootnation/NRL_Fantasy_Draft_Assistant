'use client';

import React, { useState, useEffect, useRef } from 'react';
import { PlayerMatchingService } from '../app/services/playerMatchingService';
import { Player, PlayerWeights } from '../app/types';

interface PlayerRankingProps {
  players: Player[];
  onWeightsChange?: (weights: PlayerWeights) => void;
  compact?: boolean;
  initialWeights?: PlayerWeights;
}

export default function PlayerRanking({ players, onWeightsChange, compact = false, initialWeights }: PlayerRankingProps) {
  const [matchingService] = useState(new PlayerMatchingService());
  const [isInitialized, setIsInitialized] = useState(false);
  const [userWeights, setUserWeights] = useState<PlayerWeights>(initialWeights || matchingService.getDefaultWeights());
  const [rankedPlayers, setRankedPlayers] = useState<Player[]>([]);
  const [selectedPreset, setSelectedPreset] = useState<string>('balanced');
  const isProgrammaticChange = useRef(false);

  // Function to detect which preset matches the current weights
  const detectPreset = (weights: PlayerWeights): string => {
    const balanced = matchingService.getDefaultWeights();
    const tryFocused = matchingService.createCustomWeights({
      tries: 3,
      try_assists: 2,
      line_breaks: 2,
      tackle_breaks: 2
    });
    const defensive = matchingService.createCustomWeights({
      tackles: 3,
      missed_tackles: -3,
      errors: -2,
      penalties_conceded: -2
    });

    // Check if weights match any preset (with small tolerance for floating point)
    const isEqual = (a: PlayerWeights, b: PlayerWeights) => {
      return Object.keys(a).every(key => 
        Math.abs(a[key as keyof PlayerWeights] - b[key as keyof PlayerWeights]) < 0.01
      );
    };

    if (isEqual(weights, balanced)) return 'balanced';
    if (isEqual(weights, tryFocused)) return 'try-focused';
    if (isEqual(weights, defensive)) return 'defensive';
    return 'custom';
  };

  // Update weights when initialWeights prop changes
  useEffect(() => {
    if (initialWeights) {
      setUserWeights(initialWeights);
      const detectedPreset = detectPreset(initialWeights);
      setSelectedPreset(detectedPreset);
    }
  }, [initialWeights]);

  useEffect(() => {
    const initializeService = async () => {
      await matchingService.initialize();
      setIsInitialized(true);
    };
    initializeService();
  }, [matchingService]);

  useEffect(() => {
    if (isInitialized) {
      const ranked = matchingService.rankPlayers(players, userWeights);
      setRankedPlayers(ranked);
    }
  }, [isInitialized, players, userWeights, matchingService]);

  const handleWeightChange = (field: keyof PlayerWeights, value: number) => {
    const newWeights = {
      ...userWeights,
      [field]: value
    };
    setUserWeights(newWeights);
    
    // Only detect preset if this is a user-initiated change, not programmatic
    if (!isProgrammaticChange.current) {
      const detectedPreset = detectPreset(newWeights);
      setSelectedPreset(detectedPreset);
    }
    
    if (onWeightsChange) {
      onWeightsChange(newWeights);
    }
  };

  const resetWeights = () => {
    const defaultWeights = matchingService.getDefaultWeights();
    setUserWeights(defaultWeights);
    if (onWeightsChange) {
      onWeightsChange(defaultWeights);
    }
  };

  const applyPreset = (preset: 'balanced' | 'try-focused' | 'defensive') => {
    isProgrammaticChange.current = true;
    let newWeights: PlayerWeights;
    switch (preset) {
      case 'balanced':
        newWeights = matchingService.getDefaultWeights();
        break;
      case 'try-focused':
        newWeights = matchingService.createCustomWeights({
          tries: 3,
          try_assists: 2,
          line_breaks: 2,
          tackle_breaks: 2
        });
        break;
      case 'defensive':
        newWeights = matchingService.createCustomWeights({
          tackles: 3,
          missed_tackles: -3,
          errors: -2,
          penalties_conceded: -2
        });
        break;
    }
    setUserWeights(newWeights);
    setSelectedPreset(preset);
    if (onWeightsChange) {
      onWeightsChange(newWeights);
    }
    // Reset the flag after a short delay
    setTimeout(() => {
      isProgrammaticChange.current = false;
    }, 100);
  };

  const handlePresetChange = (preset: string) => {
    if (preset === 'custom') {
      setSelectedPreset('custom');
      return;
    }
    applyPreset(preset as 'balanced' | 'try-focused' | 'defensive');
  };

  if (!isInitialized) {
    return <div>Loading player matching service...</div>;
  }

  return (
    <div className={compact ? "space-y-4" : "space-y-6"}>      
      {/* Weight Controls */}
      <div className="space-y-4">
        
        {/* Preset Dropdown */}
        <div className="mb-4">
          <label className="block text-sm font-medium text-gray-900 mb-2">Strategy Preset:</label>
          <select
            value={selectedPreset}
            onChange={(e) => handlePresetChange(e.target.value)}
            className="px-3 py-2 border border-gray-300 rounded-md text-sm text-gray-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
          >
            <option value="balanced">Balanced</option>
            <option value="try-focused">Try-Focused</option>
            <option value="defensive">Defensive</option>
            <option value="custom">Custom</option>
          </select>
        </div>

        {/* Individual Weight Controls */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {Object.entries(userWeights).map(([field, weight]) => (
            <div key={field} className="flex flex-col">
              <label className="text-sm font-medium mb-1 capitalize text-gray-900">
                {field.replace('_', ' ')}
              </label>
              <input
                type="range"
                min="-5"
                max="5"
                step="0.5"
                value={weight}
                onChange={(e) => handleWeightChange(field as keyof PlayerWeights, parseFloat(e.target.value))}
                className="w-full"
              />
              <span className="text-xs text-gray-900 mt-1">
                {weight > 0 ? '+' : ''}{weight.toFixed(1)}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
