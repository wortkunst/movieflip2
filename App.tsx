import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { MOVIES, EMOJI_MOVIES, QWERTZ_LAYOUT, HINT_EMOJIS } from './constants';
import { AnswerCell } from './types';
import HeartIcon from './components/HeartIcon';
import { playSound } from './utils/sound';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<'startScreen' | 'playing' | 'gameOver'>('startScreen');
  const [gameMode, setGameMode] = useState<'classic' | 'emoji'>('classic');
  const [playerMode, setPlayerMode] = useState<1 | 2>(1);
  const [timerMode, setTimerMode] = useState<'timer' | 'noTimer'>('timer');
  const [currentPlayer, setCurrentPlayer] = useState<1 | 2>(1);

  const [shuffledMovieIndices, setShuffledMovieIndices] = useState<number[]>([]);
  const [currentOrderIndex, setCurrentOrderIndex] = useState(0);
  const [answerCells, setAnswerCells] = useState<AnswerCell[]>([]);
  const [currentLetterIndex, setCurrentLetterIndex] = useState(0);
  const [lives, setLives] = useState(5);
  const [isCompleted, setIsCompleted] = useState(false);
  const [inputLocked, setInputLocked] = useState(false);
  const [usedHintIndices, setUsedHintIndices] = useState<Set<number>>(new Set());
  const [hintText, setHintText] = useState<string | null>(null);
  const [timeLeft, setTimeLeft] = useState(30);
  const timerRef = useRef<number | null>(null);
  
  const currentMovieList = useMemo(() => {
    return gameMode === 'classic' ? MOVIES : EMOJI_MOVIES;
  }, [gameMode]);

  const getLangEmoji = (lang: 'de' | 'en' | 'both' | undefined) => {
    if (!lang) return null;
    switch (lang) {
      case 'de':
        return '🇩🇪';
      case 'en':
        return '🇬🇧';
      case 'both':
        return '🇩🇪🇬🇧';
      default:
        return null;
    }
  };

  const loadMovie = useCallback((orderIndex: number) => {
    if (shuffledMovieIndices.length === 0) return;
    const movieIndex = shuffledMovieIndices[orderIndex];
    const movie = currentMovieList[movieIndex];
    const cells: AnswerCell[] = [];
    let letterCount = 0;
    const revealThreshold = movie.revealThreshold ?? 5;
    for (const char of movie.answer.toUpperCase()) {
      if (char !== ' ' && char !== '-' && char !== ':' && char !== '–') {
        cells.push({
          char: char,
          guess: '',
          status: 'empty',
          isFirstFive: letterCount < revealThreshold,
        });
        letterCount++;
      }
    }
    setAnswerCells(cells);
    setCurrentOrderIndex(orderIndex);
    setCurrentLetterIndex(0);
    setLives(5);
    setIsCompleted(false);
    setInputLocked(false);
    setUsedHintIndices(new Set());
    setHintText(null);
    setTimeLeft(30);
    if (playerMode === 2) {
      setCurrentPlayer((orderIndex % 2) + 1);
    }
  }, [playerMode, shuffledMovieIndices, currentMovieList]);

  const handleTimeUp = useCallback(() => {
    if (isCompleted || lives === 0) return;
    setInputLocked(true);
    setLives(0);
    playSound('lose');
    
    for(let i=0; i < answerCells.length; i++) {
        setTimeout(() => {
        setAnswerCells(prev => {
            const newCells = [...prev];
            if(newCells[i]) {
                newCells[i].guess = 'X';
                newCells[i].status = 'revealed-red';
            }
            return newCells;
        });
        }, i * 100);
    }
    setTimeout(() => {
        setIsCompleted(true);
    }, answerCells.length * 100 + 200);
  }, [answerCells, isCompleted, lives]);

  useEffect(() => {
    if (gameState === 'playing' && shuffledMovieIndices.length > 0) {
      loadMovie(currentOrderIndex);
    }
  }, [gameState, shuffledMovieIndices, loadMovie, currentOrderIndex]);


  useEffect(() => {
    if (timerMode === 'noTimer') return;

    if (timerRef.current) {
      clearInterval(timerRef.current);
    }

    if (gameState !== 'playing' || isCompleted || inputLocked || lives === 0) {
      return;
    }

    timerRef.current = window.setInterval(() => {
      setTimeLeft(prev => prev - 1);
    }, 1000);

    return () => {
      if (timerRef.current) {
        clearInterval(timerRef.current);
      }
    };
  }, [gameState, isCompleted, inputLocked, lives, timerMode]);

  useEffect(() => {
    if (timeLeft <= 0) {
        handleTimeUp();
    }
  }, [timeLeft, handleTimeUp]);

  const normalizeKey = (key: string): string => {
    const map: { [key: string]: string } = { 'ä': 'Ä', 'ö': 'Ö', 'ü': 'Ü' };
    return map[key.toLowerCase()] || key.toUpperCase();
  };
  
  const completeMovie = useCallback(() => {
    setIsCompleted(true);
  }, []);

  const checkLetter = useCallback((letter: string) => {
    if (inputLocked || isCompleted || lives === 0) return;

    let nextIndex = currentLetterIndex;
    while(nextIndex < answerCells.length && answerCells[nextIndex].status === 'correct') {
      nextIndex++;
    }

    if (nextIndex >= answerCells.length) {
      if(!isCompleted) completeMovie();
      return;
    }
    
    const movie = currentMovieList[shuffledMovieIndices[currentOrderIndex]];
    const revealThreshold = movie.revealThreshold ?? 5;

    const updatedCells = [...answerCells];
    const cell = updatedCells[nextIndex];
    cell.guess = letter;

    if (letter === cell.char) {
      playSound('correct');
      cell.status = 'correct';
      
      const firstThresholdCells = updatedCells.filter(c => c.isFirstFive);
      const areFirstThresholdComplete = firstThresholdCells.length >= revealThreshold && firstThresholdCells.every(c => c.status === 'correct');

      setAnswerCells(updatedCells);
      
      let newCurrentIndex = nextIndex + 1;
      while(newCurrentIndex < updatedCells.length && updatedCells[newCurrentIndex].status === 'correct') {
        newCurrentIndex++;
      }
      setCurrentLetterIndex(newCurrentIndex);

      if (areFirstThresholdComplete && answerCells.length > revealThreshold && !isCompleted) {
        setInputLocked(true);
        setTimeout(() => {
          for (let i = revealThreshold; i < answerCells.length; i++) {
            setTimeout(() => {
              setAnswerCells(prev => {
                const newCells = [...prev];
                if (newCells[i]) {
                  newCells[i].guess = newCells[i].char;
                  newCells[i].status = 'revealed';
                }
                return newCells;
              });
            }, (i - revealThreshold) * 100);
          }
          setTimeout(() => {
              playSound('win');
              completeMovie();
              setInputLocked(false);
          }, (answerCells.length - revealThreshold) * 100 + 300);
        }, 150);
      } else if (newCurrentIndex === answerCells.length && !isCompleted) {
        playSound('win');
        completeMovie();
      }
    } else {
      playSound('incorrect');
      setInputLocked(true);
      cell.status = 'incorrect';
      setAnswerCells(updatedCells);
      const newLives = lives - 1;
      setLives(newLives);

      setTimeout(() => {
        if (newLives > 0) {
          cell.guess = '';
          cell.status = 'empty';
          setAnswerCells([...updatedCells]);
          setInputLocked(false);
        } else {
          playSound('lose');
           for(let i=0; i < answerCells.length; i++) {
             setTimeout(() => {
              setAnswerCells(prev => {
                const newCells = [...prev];
                if(newCells[i]) {
                  newCells[i].guess = 'X';
                  newCells[i].status = 'revealed-red';
                }
                return newCells;
              });
             }, i * 100);
           }
           setTimeout(() => setIsCompleted(true), answerCells.length * 100 + 200);
        }
      }, 500);
    }
  }, [answerCells, currentLetterIndex, inputLocked, isCompleted, lives, completeMovie, currentMovieList, shuffledMovieIndices, currentOrderIndex]);

  const handleKeyPress = useCallback((event: KeyboardEvent) => {
    if (gameState !== 'playing') return;
    const key = normalizeKey(event.key);
    if (key.length === 1 && /[A-ZÄÖÜ]/.test(key)) {
      checkLetter(key);
    }
  }, [checkLetter, gameState]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyPress);
    return () => {
      document.removeEventListener('keydown', handleKeyPress);
    };
  }, [handleKeyPress]);

  const nextMovie = () => {
    if (currentOrderIndex + 1 >= currentMovieList.length) {
      setGameState('gameOver');
    } else {
      loadMovie(currentOrderIndex + 1);
    }
  };

  const restartGame = () => {
    setGameState('startScreen');
    setAnswerCells([]);
    setShuffledMovieIndices([]);
  };

  const startGame = () => {
    const indices = Array.from(Array(currentMovieList.length).keys());
    for (let i = indices.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [indices[i], indices[j]] = [indices[j], indices[i]];
    }
    setShuffledMovieIndices(indices);
    setCurrentOrderIndex(0);
    setGameState('playing');
  };
  
  const handleHint = (index: number) => {
    if (lives <= 1 || inputLocked || isCompleted || usedHintIndices.has(index)) return;
    
    const movie = currentMovieList[shuffledMovieIndices[currentOrderIndex]];

    if (index === 0) {
      playSound('hint');
      setLives(l => l - 1);
      setUsedHintIndices(prev => new Set(prev).add(index));
      setHintText(`Actor: ${movie.actor}`);
    } else if (index === 1) {
      playSound('hint');
      setLives(l => l - 1);
      setUsedHintIndices(prev => new Set(prev).add(index));
      setHintText(`Year: ${movie.year}`);
    } else if (index === 2) {
      playSound('hint');
      setLives(l => l - 1);
      setUsedHintIndices(prev => new Set(prev).add(index));
      setHintText(`Quote: "${movie.quote}"`);
    } else { // Reveal letters
      const allEmptyIndices = answerCells
        .map((cell, idx) => (cell.status === 'empty' ? idx : -1))
        .filter((idx) => idx !== -1);
      
      const firstFiveEmptyIndices = answerCells
        .map((cell, idx) => (cell.status === 'empty' && cell.isFirstFive ? idx : -1))
        .filter((idx) => idx !== -1);
      
      let revealableIndices = [...allEmptyIndices];
      if (firstFiveEmptyIndices.length === 1) {
        const lastFirstFiveIndex = firstFiveEmptyIndices[0];
        revealableIndices = allEmptyIndices.filter(idx => idx !== lastFirstFiveIndex);
      }

      if (revealableIndices.length === 0) return;

      playSound('hint');
      setLives(l => l - 1);
      setUsedHintIndices(prev => new Set(prev).add(index));

      const shuffledIndices = revealableIndices.sort(() => 0.5 - Math.random());
      const indicesToReveal = shuffledIndices.slice(0, Math.min(3, revealableIndices.length));

      const newCells = [...answerCells];
      indicesToReveal.forEach(idx => {
        if (newCells[idx]) {
          newCells[idx].guess = newCells[idx].char;
          newCells[idx].status = 'correct';
        }
      });

      let newCurrentIndex = 0;
      while (newCurrentIndex < newCells.length && newCells[newCurrentIndex].status === 'correct') {
        newCurrentIndex++;
      }

      setAnswerCells(newCells);
      setCurrentLetterIndex(newCurrentIndex);

      const isNowComplete = newCells.every(c => c.status === 'correct');
      if (isNowComplete && !isCompleted) {
        playSound('win');
        completeMovie();
      }
    }
  }

  const goToPreviousMovie = () => {
    if (currentOrderIndex > 0) {
      loadMovie(currentOrderIndex - 1);
    }
  };

  const goToNextMovie = () => {
    if (currentOrderIndex < currentMovieList.length - 1) {
      loadMovie(currentOrderIndex + 1);
    }
  };

  const renderAnswerCells = () => {
    if (shuffledMovieIndices.length === 0) return null;
    const movie = currentMovieList[shuffledMovieIndices[currentOrderIndex]];
    const answer = movie.answer.toUpperCase();
    let cellIndex = 0;
    const elements = [];

    for (let i = 0; i < answer.length; i++) {
        if (answer[i] === ' ') {
            elements.push(<div key={`space-${i}`} className="w-4 h-12 md:w-7 md:h-12" />);
        } else if (answer[i] === '-' || answer[i] === ':' || answer[i] === '–') {
            elements.push(
                <div key={`special-${i}`} className="w-4 h-12 md:w-7 md:h-12 flex justify-center items-center text-2xl md:text-3xl font-bold text-gray-600">
                    {answer[i]}
                </div>
            );
        } else {
            const cell = answerCells[cellIndex];
            if (cell) {
                const statusClasses: {[key: string]: string} = {
                    'empty': `border-gray-300 ${cell.isFirstFive ? 'border-green-200' : ''}`,
                    'correct': 'bg-green-500 border-green-600 text-white animate-correctPulse',
                    'incorrect': 'bg-red-500 border-red-600 text-white animate-shake',
                    'revealed': 'bg-green-100 border-green-300 text-green-800 animate-reveal',
                    'revealed-red': 'bg-red-400 border-red-500 text-white animate-revealRed',
                };
                elements.push(
                    <div key={`cell-${cellIndex}`} className={`w-10 h-10 md:w-12 md:h-12 border-4 rounded-lg flex justify-center items-center text-xl md:text-2xl font-bold transition-all duration-300 ${statusClasses[cell.status]}`}>
                        {cell.guess}
                    </div>
                );
            }
            cellIndex++;
        }
    }
    return <div className="flex flex-wrap gap-1.5 justify-center">{elements}</div>;
  };

  const canUseFourthHint = useMemo(() => {
    const emptyCellCount = answerCells.filter(cell => cell.status === 'empty').length;
    return emptyCellCount > 5;
  }, [answerCells]);
  
  const getTimerColor = () => {
    if (isCompleted || lives === 0) return 'bg-gray-300';
    if (timeLeft <= 5) return 'bg-red-500';
    if (timeLeft <= 15) return 'bg-yellow-400';
    return 'bg-green-500';
  };
  
  const currentMovie = shuffledMovieIndices.length > 0 ? currentMovieList[shuffledMovieIndices[currentOrderIndex]] : null;

  return (
    <div className="min-h-screen flex justify-center items-center p-2 md:p-5 tracking-wide">
      <div className="bg-white rounded-2xl p-4 md:p-8 shadow-2xl max-w-3xl w-full">
        {gameState === 'startScreen' && (
          <div id="startScreen" className="text-center p-4 md:p-8">
            <h1 className="text-[#8b0000] text-5xl font-bold mb-8 tracking-wider">Movie Flip</h1>
            
            <div className="mb-6">
                <h2 className="text-xl text-gray-700 mb-3">Spielmodus</h2>
                <div className="flex justify-center gap-4">
                    <button onClick={() => setGameMode('classic')} className={`px-6 py-2 rounded-lg text-lg font-semibold transition ${gameMode === 'classic' ? 'bg-[#8b0000] text-white shadow-md' : 'bg-gray-200 text-gray-800 hover:bg-gray-300'}`}>Classic</button>
                    <button onClick={() => setGameMode('emoji')} className={`px-6 py-2 rounded-lg text-lg font-semibold transition ${gameMode === 'emoji' ? 'bg-[#8b0000] text-white shadow-md' : 'bg-gray-200 text-gray-800 hover:bg-gray-300'}`}>Emoji</button>
                </div>
            </div>

            <div className="mb-6">
                <h2 className="text-xl text-gray-700 mb-3">Spieler</h2>
                <div className="flex justify-center gap-4">
                    <button onClick={() => setPlayerMode(1)} className={`px-6 py-2 rounded-lg text-lg font-semibold transition ${playerMode === 1 ? 'bg-[#8b0000] text-white shadow-md' : 'bg-gray-200 text-gray-800 hover:bg-gray-300'}`}>1 Spieler</button>
                    <button onClick={() => setPlayerMode(2)} className={`px-6 py-2 rounded-lg text-lg font-semibold transition ${playerMode === 2 ? 'bg-[#8b0000] text-white shadow-md' : 'bg-gray-200 text-gray-800 hover:bg-gray-300'}`}>2 Spieler</button>
                </div>
            </div>

            <div className="mb-8">
                <h2 className="text-xl text-gray-700 mb-3">Zeitlimit</h2>
                <div className="flex justify-center gap-4">
                    <button onClick={() => setTimerMode('timer')} className={`px-6 py-2 rounded-lg text-lg font-semibold transition ${timerMode === 'timer' ? 'bg-[#8b0000] text-white shadow-md' : 'bg-gray-200 text-gray-800 hover:bg-gray-300'}`}>Timer</button>
                    <button onClick={() => setTimerMode('noTimer')} className={`px-6 py-2 rounded-lg text-lg font-semibold transition ${timerMode === 'noTimer' ? 'bg-[#8b0000] text-white shadow-md' : 'bg-gray-200 text-gray-800 hover:bg-gray-300'}`}>Kein Timer</button>
                </div>
            </div>

            <button 
              onClick={startGame} 
              className="w-full max-w-xs mx-auto px-8 py-4 bg-green-600 text-white rounded-lg text-xl cursor-pointer transition-all hover:bg-green-700 active:scale-95 font-bold shadow-lg"
            >
                SPIEL STARTEN
            </button>
          </div>
        )}

        {gameState === 'playing' && currentMovie && (
          <>
            <div className="flex justify-between items-center mb-6">
              <div className="text-xl font-bold text-[#8b0000] tracking-wider h-7">
                {playerMode === 2 && `SPIELER ${currentPlayer}`}
              </div>
              <div className="flex gap-2">
                {[...Array(5)].map((_, i) => (
                  <HeartIcon key={i} lost={i >= lives} />
                ))}
              </div>
            </div>

            <div id="gameArea">
              {timerMode === 'timer' && (
                <div className="w-full bg-gray-200 rounded-full h-2.5 mb-4">
                  <div
                    className={`h-2.5 rounded-full transition-all duration-1000 ease-linear ${getTimerColor()}`}
                    style={{ width: `${(timeLeft / 30) * 100}%` }}
                  ></div>
                </div>
              )}

              <div className={`flex justify-center items-start text-[#8b0000] font-bold ${gameMode === 'emoji' ? 'text-4xl md:text-5xl' : 'text-3xl md:text-4xl tracking-[3px]'}`}>
                <div className="flex items-start gap-x-2">
                  <span className="text-lg pt-1">{getLangEmoji(currentMovie.lang)}</span>
                  <span className="text-center">{gameMode === 'classic' ? currentMovie.flip.toUpperCase() : currentMovie.flip}</span>
                </div>
              </div>
              <div className="text-center text-2xl text-gray-400 my-2">⇅</div>
              <div className="mb-6">
                {renderAnswerCells()}
              </div>
              
              <div className="flex flex-col items-stretch gap-2 mx-auto">
                {QWERTZ_LAYOUT.map((row, rowIndex) => (
                  <div key={rowIndex} className="flex gap-1">
                    {row.map((key) => {
                      const isHint = HINT_EMOJIS.includes(key);
                      const hintIndex = HINT_EMOJIS.indexOf(key);
                      
                      const isFourthHintDisabled = hintIndex === 3 && !canUseFourthHint;
                      const isDisabled = isHint && (isCompleted || lives <= 1 || usedHintIndices.has(hintIndex) || isFourthHintDisabled);
                      
                      return (
                        <div
                          key={key}
                          onClick={() => {
                            if (isDisabled || !isHint && (isCompleted || inputLocked)) return;
                            if (isHint) {
                              handleHint(hintIndex);
                            } else {
                              checkLetter(key);
                            }
                          }}
                          className={`
                            flex-1 h-10 md:h-11 rounded-md text-center font-bold select-none transition-all duration-150 flex items-center justify-center
                            ${isDisabled
                                ? 'bg-gray-200 text-gray-400 cursor-not-allowed pointer-events-none opacity-60'
                                : isHint
                                    ? 'bg-amber-100 hover:bg-amber-200 cursor-pointer'
                                    : 'bg-gray-200 hover:bg-gray-300 active:bg-red-200 active:scale-95 cursor-pointer'
                            }
                          `}
                        >
                          {key}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>

              <div className="text-center mt-4 text-gray-800 h-6">{hintText}</div>

              <button
                id="nextButton"
                onClick={nextMovie}
                className={`w-full md:w-auto mt-6 mx-auto px-8 py-3 bg-[#8b0000] text-white rounded-lg text-lg cursor-pointer transition-all hover:bg-[#a10000] ${isCompleted ? 'block' : 'hidden'}`}
              >
                NÄCHSTER FILM →
              </button>
            </div>
          </>
        )}

        {gameState === 'gameOver' && (
          <div id="gameOver" className="text-center">
            <h2 className="text-[#8b0000] text-3xl md:text-4xl font-bold mb-5">🎉 GLÜCKWUNSCH!</h2>
            <div className="text-xl md:text-2xl text-gray-800 mb-5">DU HAST ALLE {currentMovieList.length} FILME GESCHAFFT!</div>
            <button
              id="restartButton"
              onClick={restartGame}
              className="px-8 py-3 bg-green-600 text-white rounded-lg text-lg cursor-pointer transition-colors hover:bg-green-700"
            >
              NOCHMAL SPIELEN
            </button>
          </div>
        )}
      </div>
      {gameState === 'playing' && (
        <div className="fixed bottom-4 right-4 flex gap-2 items-center">
          <button
            onClick={goToPreviousMovie}
            disabled={currentOrderIndex === 0}
            className="w-10 h-10 bg-gray-700 text-white rounded-full flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-600 transition shadow-lg"
            aria-label="Previous question"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <div className="text-sm font-bold text-gray-300 bg-gray-800/50 px-2 py-1 rounded">
            {currentOrderIndex + 1}/{currentMovieList.length}
          </div>
          <button
            onClick={goToNextMovie}
            disabled={currentOrderIndex === currentMovieList.length - 1}
            className="w-10 h-10 bg-gray-700 text-white rounded-full flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed hover:bg-gray-600 transition shadow-lg"
            aria-label="Next question"
          >
            <svg xmlns="http://www.w3.org/2000/svg" className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
            </svg>
          </button>
        </div>
      )}
    </div>
  );
};

export default App;
