document.addEventListener('DOMContentLoaded', () => {
  const cameraContainer = document.getElementById('camera-container');
  const actionPrompt = document.getElementById('action-prompt');
  const chatDisplay = document.getElementById('chat-display');
  const descriptionText = document.getElementById('descriptionText');
  const localVideo = document.getElementById('localVideo');
  const flipCameraBtn = document.getElementById('flipCameraBtn');

  let localStream = null;
  let isAiRunning = false;
  let currentFacingMode = 'environment';
  let recognition = null;
  let isListening = false;
  let aiLoopTimeout = null;

  // Initialize Speech Recognition
  function initSpeechRecognition() {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRecognition) {
      recognition = new SpeechRecognition();
      recognition.continuous = true;
      recognition.interimResults = false;
      recognition.lang = 'en-US';

      recognition.onstart = () => {
        isListening = true;
        console.log("Iris is listening...");
      };

      recognition.onresult = async (event) => {
        const transcript = event.results[event.results.length - 1][0].transcript.toLowerCase();
        console.log("User said:", transcript);

        // Immediate Interruption
        if (transcript.length > 2) {
          window.speechSynthesis.cancel();
          clearTimeout(aiLoopTimeout);

          descriptionText.textContent = "Processing your question...";
          await handleUserQuestion(transcript);
        }
      };

      recognition.onerror = (event) => {
        console.error("Speech recognition error:", event.error);
        isListening = false;
      };

      recognition.onend = () => {
        isListening = false;
        if (isAiRunning) {
          try { recognition.start(); } catch(e) {}
        }
      };
    }
  }

  async function handleUserQuestion(question) {
    const dataUrl = captureFrame();
    if (!dataUrl) return;

    try {
      const response = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: `The user just asked: "${question}". Answer this question based on what you see in the camera frame. Be direct and concise.` },
              { type: 'image_url', image_url: { url: dataUrl } }
            ]
          }],
          max_tokens: 300
        })
      });

      if (response.ok) {
        const result = await response.json();
        const answer = result.choices[0].message.content;
        descriptionText.textContent = answer;
        speakText(answer, () => {
          aiLoopTimeout = setTimeout(runAiLoop, 2000);
        });
      }
    } catch (err) {
      console.error("Question handling error:", err);
      runAiLoop();
    }
  }

  function captureFrame() {
    if (localVideo.videoWidth && localVideo.videoHeight) {
      const canvas = document.createElement('canvas');
      canvas.width = localVideo.videoWidth;
      canvas.height = localVideo.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(localVideo, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL('image/jpeg', 0.8);
    }
    return null;
  }

  function speakText(text, callback) {
    if ('speechSynthesis' in window) {
      if (recognition && isListening) recognition.stop();
      window.speechSynthesis.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.05;
      utterance.pitch = 1.15;
      utterance.volume = 1.0;

      utterance.onend = () => {
        if (callback) callback();
        if (isAiRunning && recognition && !isListening) {
          try { recognition.start(); } catch(e) {}
        }
      };

      window.speechSynthesis.speak(utterance);
    } else if (callback) {
      callback();
    }
  }

  function speakInstruction(text) {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.95;
      utterance.pitch = 1.0;
      window.speechSynthesis.speak(utterance);
    }
  }

  async function startIris() {
    if (isAiRunning) return;
    isAiRunning = true;

    try {
      await setupCamera();

      cameraContainer.classList.remove('hidden');
      actionPrompt.classList.add('hidden');
      chatDisplay.classList.remove('hidden');
      flipCameraBtn.classList.remove('hidden');

      initSpeechRecognition();
      speakText("Hello! I am Iris. I'm watching now. Ask me anything or just let me describe what I see.", () => {
        runAiLoop();
        if (recognition && !isListening) recognition.start();
      });
    } catch (err) {
      console.error('Start error:', err);
      isAiRunning = false;
      speakText("I couldn't access your camera. Please make sure you have given permission and try again.");
    }
  }

  async function setupCamera() {
    if (localStream) {
      localStream.getTracks().forEach(track => track.stop());
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: currentFacingMode } },
        audio: false
      });
      localStream = stream;
    } catch (err) {
      console.warn("Failed to get camera with facingMode, falling back to default:", err);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: true,
        audio: false
      });
      localStream = stream;
    }

    localVideo.srcObject = localStream;
    await localVideo.play();
  }

  async function runAiLoop() {
    if (!isAiRunning) return;

    const dataUrl = captureFrame();
    if (!dataUrl) {
      aiLoopTimeout = setTimeout(runAiLoop, 1000);
      return;
    }

    try {
      const response = await fetch('/api/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'gpt-4o-mini',
          messages: [{
            role: 'user',
            content: [
              { type: 'text', text: 'Describe this scene concisely for a blind person. Focus on movement or new objects. Under 30 words.' },
              { type: 'image_url', image_url: { url: dataUrl } }
            ]
          }],
          max_tokens: 300
        })
      });

      if (response.ok) {
        const result = await response.json();
        const description = result.choices[0].message.content;
        descriptionText.textContent = description;
        speakText(description, () => {
          aiLoopTimeout = setTimeout(runAiLoop, 4000);
        });
      } else {
        aiLoopTimeout = setTimeout(runAiLoop, 5000);
      }
    } catch (err) {
      aiLoopTimeout = setTimeout(runAiLoop, 5000);
    }
  }

  // Camera Flip Logic
  flipCameraBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    currentFacingMode = currentFacingMode === 'environment' ? 'user' : 'environment';
    await setupCamera();
    speakText(`Switched to ${currentFacingMode === 'user' ? 'front' : 'back'} camera.`);
  });

  // Global Tap to Start / Interrupt
  document.addEventListener('click', () => {
    if (window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      return;
    }
    if (!isAiRunning) startIris();
  });

  // Initial prompt
  setTimeout(() => {
    if (!isAiRunning) speakInstruction("Tap anywhere to start Iris.");
  }, 1000);
});
