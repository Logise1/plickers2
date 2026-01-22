const firebaseConfig = {
    databaseURL: "https://teams2-f4d6d-default-rtdb.europe-west1.firebasedatabase.app/"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

const video = document.getElementById('video');
const canvas = document.getElementById('canvas');
const context = canvas.getContext('2d');
const statusText = document.getElementById('status-text');
const lastScanned = document.getElementById('last-scanned');

// Off-screen canvas for optimized detection processing
const detectionCanvas = document.createElement('canvas');
const detectionContext = detectionCanvas.getContext('2d');

let detector = null;
const lastAnswers = {}; // Map id -> {answer, timestamp} to throttle

// Check if environment is secure (needed for Camera access on non-localhost)
if (location.hostname !== "localhost" && location.hostname !== "127.0.0.1" && location.protocol !== 'https:') {
    statusText.textContent = "ERROR: REQUIERE HTTPS";
    statusText.style.color = '#ef4444';
    alert("Para usar la cámara, debes acceder vía HTTPS o Localhost. Chrome bloquea la cámara en conexiones HTTP inseguras.");
}

function startCamera(constraints) {
    statusText.textContent = "INICIANDO CÁMARA...";
    navigator.mediaDevices.getUserMedia(constraints)
        .then(stream => {
            video.srcObject = stream;
            video.setAttribute('playsinline', 'true');
            video.play();
            video.onloadedmetadata = () => {
                resizeCanvas();
                window.addEventListener('resize', resizeCanvas);
                startScanning();
                statusText.textContent = "ESCANEANDO...";
                statusText.style.color = '#10b981';
            };
        })
        .catch(err => {
            console.warn("Camera failed with constraints:", constraints, err);

            // Fallback: If 'environment' fails, try any video camera
            if (constraints.video.facingMode === 'environment') {
                statusText.textContent = "REINTENTANDO CÁMARA...";
                startCamera({ audio: false, video: true });
            } else {
                statusText.textContent = "ERROR DE CÁMARA: " + err.name;
                statusText.style.color = '#ef4444';
                console.error(err);
                alert("No se pudo acceder a la cámara. Asegúrate de permitir el permiso. Error: " + err.name);
            }
        });
}

// Initial attempt with preferred constraints
startCamera({
    audio: false,
    video: { facingMode: 'environment' }
});

function resizeCanvas() {
    // Math visuals to video size
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;

    // Optimize detection resolution (limit max width for performance)
    // 480px width is usually sufficient for reliable ArUco detection and much faster
    const detectionScale = Math.min(1, 480 / video.videoWidth);
    detectionCanvas.width = video.videoWidth * detectionScale;
    detectionCanvas.height = video.videoHeight * detectionScale;
}

function startScanning() {
    if (window.AR) {
        detector = new AR.Detector();
        requestAnimationFrame(tick);
    } else {
        setTimeout(startScanning, 100);
    }
}

function tick() {
    requestAnimationFrame(tick);

    if (video.readyState === video.HAVE_ENOUGH_DATA) {
        // Clear display canvas (video element below shows the feed)
        context.clearRect(0, 0, canvas.width, canvas.height);

        // Draw video to smaller detection canvas
        detectionContext.drawImage(video, 0, 0, detectionCanvas.width, detectionCanvas.height);
        const imageData = detectionContext.getImageData(0, 0, detectionCanvas.width, detectionCanvas.height);

        let markers = [];
        try {
            markers = detector.detect(imageData);
        } catch (e) {
            console.error("Detection error", e);
        }

        // Scale marker coordinates back up to display size
        const scaleX = canvas.width / detectionCanvas.width;
        const scaleY = canvas.height / detectionCanvas.height;

        if (markers && markers.length > 0) {
            markers.forEach(marker => {
                marker.corners.forEach(corner => {
                    corner.x *= scaleX;
                    corner.y *= scaleY;
                });
            });

            drawCorners(markers);
            processMarkers(markers);
        }
    }
}

function drawCorners(markers) {
    if (!markers || markers.length === 0) return;

    context.lineWidth = 3;
    markers.forEach(marker => {
        const corners = marker.corners;

        context.beginPath();
        context.strokeStyle = "rgba(16, 185, 129, 0.8)";
        context.moveTo(corners[0].x, corners[0].y);
        for (let i = 1; i < corners.length; i++) {
            context.lineTo(corners[i].x, corners[i].y);
        }
        context.closePath();
        context.stroke();

        context.beginPath();
        context.strokeStyle = "rgba(239, 68, 68, 0.8)";
        context.moveTo(corners[0].x, corners[0].y);
        context.lineTo(corners[1].x, corners[1].y);
        context.stroke();

        context.fillStyle = "#fff";
        context.font = "bold 20px Inter, sans-serif";
        context.fillText("ID: " + marker.id, corners[0].x, corners[0].y - 15);
    });
}

function processMarkers(markers) {
    if (!markers) return;

    markers.forEach(marker => {
        const corners = marker.corners;

        const centerX = (corners[0].x + corners[1].x + corners[2].x + corners[3].x) / 4;
        const centerY = (corners[0].y + corners[1].y + corners[2].y + corners[3].y) / 4;

        const topMidX = (corners[0].x + corners[1].x) / 2;
        const topMidY = (corners[0].y + corners[1].y) / 2;

        const vecX = topMidX - centerX;
        const vecY = topMidY - centerY;

        const angle = Math.atan2(vecY, vecX);
        const deg = angle * 180 / Math.PI;

        let answer = '';

        if (deg > -135 && deg < -45) {
            answer = 'A';
        } else if (deg >= -45 && deg <= 45) {
            answer = 'D';
        } else if (deg > 45 && deg < 135) {
            answer = 'C';
        } else {
            answer = 'B';
        }

        const now = Date.now();
        const last = lastAnswers[marker.id];

        // Increased throttle to prevent flickering updates, but allow correction if answer changes
        if (!last || last.answer !== answer || (now - last.timestamp > 1000)) {

            lastScanned.innerHTML = `Estudiante <span style="color:var(--accent-color)">${marker.id}</span>: <span style="font-size:1.5em">${answer}</span>`;

            if (window.navigator && window.navigator.vibrate) {
                window.navigator.vibrate(50);
            }

            // Firebase Write
            db.ref('plickers/answers/' + marker.id).set({
                answer: answer,
                timestamp: firebase.database.ServerValue.TIMESTAMP
            }).catch(e => console.error(e));

            lastAnswers[marker.id] = { answer: answer, timestamp: now };
        }
    });
}
