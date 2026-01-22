const firebaseConfig = {
    databaseURL: "https://teams2-f4d6d-default-rtdb.europe-west1.firebasedatabase.app/"
};
firebase.initializeApp(firebaseConfig);
const db = firebase.database();

const grid = document.getElementById('grid');
const totalStudents = 20;
const connectionStatus = document.getElementById('connection-status');

// Initialize Grid
function initGrid() {
    grid.innerHTML = '';
    for (let i = 1; i <= totalStudents; i++) {
        const card = document.createElement('div');
        card.className = 'student-card glass';
        card.id = `student-${i}`;

        const idLabel = document.createElement('div');
        idLabel.className = 'student-id';
        idLabel.textContent = i;

        const statusLabel = document.createElement('div');
        statusLabel.className = 'student-status';
        statusLabel.textContent = 'Pendiente...';

        card.appendChild(idLabel);
        card.appendChild(statusLabel);
        grid.appendChild(card);
    }
}

initGrid();

// Monitor Connection
const connectedRef = db.ref(".info/connected");
connectedRef.on("value", (snap) => {
    if (snap.val() === true) {
        connectionStatus.textContent = "● Conectado";
        connectionStatus.style.color = 'var(--success-color)';
    } else {
        connectionStatus.textContent = "● Desconectado";
        connectionStatus.style.color = 'var(--error-color)';
    }
});

// Listen for Answers
// We listen to 'plickers/answers'
const answersRef = db.ref('plickers/answers');

// Handle new or existing answers
answersRef.on('child_added', (snapshot) => {
    updateCard(snapshot.key, snapshot.val());
});

// Handle changed answers (if student scans again)
answersRef.on('child_changed', (snapshot) => {
    updateCard(snapshot.key, snapshot.val());
});

function updateCard(studentId, data) {
    // data: { answer: 'A', timestamp: ... }
    const card = document.getElementById(`student-${studentId}`);
    if (card) {
        card.classList.add('answered', 'pulse');
        const status = card.querySelector('.student-status');
        status.textContent = 'Respondido'; // + data.answer if you want
        status.style.color = 'var(--success-color)';

        // Remove pulse after animation
        setTimeout(() => {
            card.classList.remove('pulse');
        }, 300);
    }
}
