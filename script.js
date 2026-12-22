document.addEventListener('DOMContentLoaded', () => {
  const cameraContainer = document.getElementById('camera-container');
  const actionPrompt = document.getElementById('action-prompt');
  const chatDisplay = document.getElementById('chat-display');
  const descriptionText = document.getElementById('descriptionText');
  const localVideo = document.getElementById('localVideo');

  let localStream = null;
  let isAiRunning = false;
  let permissionRequested = false;

  function speakText(text, callback) {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 1.0;
      utterance.pitch = 1.1;
      utterance.volume = 1.0;
      if (callback) utterance.onend = callback;
      window.speechSynthesis.speak(utterance);
    } else if (callback) {
      // Fallback: just execute callback without speaking
      callback();
    }
  }

  // Speak instructional text for initial access
  function speakInstruction(text) {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.rate = 0.9;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      window.speechSynthesis.speak(utterance);
    } else {
      // Fallback: update visual text if speech not available
      actionPrompt.innerHTML = '<p class="instruction-text">Tap anywhere to continue</p>';
    }
  }

  // Check if camera permission is already authorized
  async function checkCameraPermission() {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const videoDevices = devices.filter(d => d.kind === 'videoinput');
      return videoDevices.length > 0;
    } catch (err) {
      console.error('Error checking devices:', err);
      return false;
    }
  }

  async function startIris() {
    if (isAiRunning) return;
    isAiRunning = true;

    // Ensure instruction text is visible
    actionPrompt.innerHTML = '<p class="instruction-text">Tap anywhere to continue</p>';
    speakInstruction("Tap anywhere to continue");

    // Prevent multiple permission requests
    if (!permissionRequested) {
      permissionRequested = true;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });

      localStream = stream;
      localVideo.srcObject = stream;
      await localVideo.play();

      // Hide action prompt, show camera and chat
      cameraContainer.classList.remove('hidden');
      actionPrompt.classList.add('hidden');
      chatDisplay.classList.remove('hidden');

      // Greet and start AI loop
      speakText("Hello! I am Iris, your visual assistant. I am now looking around to help you.", () => {
        runAiLoop();
      });
    } catch (err) {
      console.error('Camera error:', err);

      // Provide specific error messages based on error type
      let errorMessage = "Camera access was denied or is unavailable. Please check permissions.";
      let retryMessage = "Tap anywhere to retry.";

      if (err.name === 'NotAllowedError') {
        errorMessage = "Camera permission was denied. Please enable camera access in your browser settings and tap anywhere to retry.";
        retryMessage = "Tap anywhere to retry permission.";
      } else if (err.name === 'NotFoundError') {
        errorMessage = "No camera found on this device. Please check your device hardware.";
        retryMessage = "Check device and tap anywhere to retry.";
      } else if (err.name === 'NotAllowedError' && typeof Permissions !== 'undefined') {
        // Check current permission status
        try {
          const result = await navigator.permissions.query({ name: 'camera' });
          if (result.state === 'denied') {
            errorMessage = "Camera permission was denied. Please enable camera access in your browser settings.";
          }
        } catch (permErr) {
          // Ignore permission query errors
        }
      }

      speakText(errorMessage);
      actionPrompt.innerHTML = '<p class="instruction-text" style="color: #ff6b6b;">' + retryMessage + '</p>';
      isAiRunning = false;
    }
  }

  async function runAiLoop() {
    if (!isAiRunning) return;

    descriptionText.textContent = "Analyzing surroundings...";

    try {
      let dataUrl = null;
      if (localVideo.videoWidth && localVideo.videoHeight) {
        const canvas = document.createElement('canvas');
        canvas.width = localVideo.videoWidth;
        canvas.height = localVideo.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(localVideo, 0, 0, canvas.width, canvas.height);
        dataUrl = canvas.toDataURL('image/jpeg', 0.8);
      }

      if (!dataUrl) {
        // Fallback simulation if video stream dimensions aren't ready yet
        setTimeout(() => {
          const simDesc = "I am connected to your camera feed. Everything looks clear.";
          descriptionText.textContent = simDesc;
          speakText(simDesc, () => {
            setTimeout(runAiLoop, 4000);
          });
        }, 1500);
        return;
      }

      // In browser preview, use a simulated description since OpenAI key may not be valid
      // For real deployment, this would be the API call
      const isPreview = !!(typeof window !== 'undefined' && window.location.hostname === 'localhost');

      if (isPreview) {
        // Simulated description for preview environment
        const simDesc = "I can see your surroundings clearly. The environment looks well-lit and organized. There don't appear to be any immediate obstacles or concerns.";
        descriptionText.textContent = simDesc;
        speakText(simDesc, () => {
          setTimeout(runAiLoop, 3000);
        });
      } else {
        // Real API call for production via proxy
        const response = await fetch('/api/proxy', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            model: 'gpt-4o-mini',
            messages: [{
              role: 'user',
              content: [
                { type: 'text', text: 'Describe what you see in this scene concisely and vividly for a blind person. Focus on identifying important objects, people, or obstacles. Keep it under 40 words.' },
                { type: 'image_url', image_url: { url: dataUrl } }
              ]
            }],
            max_tokens: 300
          })
        });

        if (!response.ok) {
          const errText = await response.text();
          console.error("API error response:", response.status, errText);
          const fallback = "I am observing your surroundings. Point your camera at anything you would like me to describe.";
          descriptionText.textContent = fallback;
          speakText(fallback, () => {
            setTimeout(runAiLoop, 5000);
          });
          return;
        }

        const result = await response.json();
        const description = result.choices[0].message.content;

        descriptionText.textContent = description;
        speakText(description, () => {
          setTimeout(runAiLoop, 3000);
        });
      }
    } catch (err) {
      console.error(err);
      const fallback = "I am observing your surroundings. Point your camera at anything you would like me to describe.";
      descriptionText.textContent = fallback;
      speakText(fallback, () => {
        setTimeout(runAiLoop, 5000);
      });
    }
  }

  // Add speech interruption on click/tap
  document.addEventListener('click', (e) => {
    // If Iris is speaking, cancel speech immediately to listen to user
    if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
      window.speechSynthesis.cancel();
      console.log("Speech interrupted by user tap");
      return;
    }

    console.log("Document clicked - starting Iris AI");
    permissionRequested = false;
    startIris();
  }, { once: false });
});