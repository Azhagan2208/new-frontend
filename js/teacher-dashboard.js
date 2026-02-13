let currentQuestions = [];
document.addEventListener('DOMContentLoaded', async () => {

    const token = localStorage.getItem('teacherToken');
    if (!token) {
        window.location.href = './teacher-login.html';
        return;
    }

    const urlParams = new URLSearchParams(window.location.search);
    const roomId = urlParams.get('room_id');

    if (!roomId || roomId === 'undefined') {
        alert('No room specified!');
        window.location.href = './create-room.html';
        return;
    }

    await loadRoomDetails(roomId, token);

    await loadQuestions(roomId, token);

    setInterval(() => {
        loadQuestions(roomId, token);
    }, 5000);
    const copyBtn = document.querySelector('.copy-btn');
    copyBtn.addEventListener('click', () => {
        const codeText = document.querySelector('.room-code').textContent;
        navigator.clipboard.writeText(codeText);
        const originalText = copyBtn.textContent;
        copyBtn.textContent = 'Copied!';
        setTimeout(() => copyBtn.textContent = originalText, 2000);
    });

    const closeBtn = document.getElementById('closeRoomBtn');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => closeRoomAndExport(roomId, token));
    }
});

async function loadRoomDetails(roomId, token) {
    try {
        const response = await fetch(`${API_BASE_URL}/rooms/${roomId}`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();

        if (response.ok) {
            document.querySelector('.room-title h1').textContent = data.title;
            document.querySelector('.session-id strong').textContent = data.room_code;
            document.querySelector('.room-code').textContent = data.room_code;
            const studentCountElem = document.getElementById('studentCount');
            if (studentCountElem) {
                studentCountElem.textContent = data.participant_count || 0;
            }
        }
    } catch (error) {
        console.error('Error loading room:', error);
    }
}

async function loadQuestions(roomId, token) {
    try {
        const response = await fetch(`${API_BASE_URL}/rooms/${roomId}/questions?sort=votes`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();

        if (response.ok && data.success) {
            const questions = data.questions || [];

            updateStats(questions);
            renderQuestionsList(questions, roomId, token);
            currentQuestions = questions; // Store for PDF export

            // Also refresh room details to get updated student count (if unique names are used)
            const roomRes = await fetch(`${API_BASE_URL}/rooms/${roomId}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const roomData = await roomRes.json();
            if (roomRes.ok) {
                const studentCountElem = document.getElementById('studentCount');
                if (studentCountElem) {
                    studentCountElem.textContent = roomData.participant_count || 0;
                }
            }
        }
    } catch (error) {
        console.error('Error loading questions:', error);
    }
}


function updateStats(questions) {
    const total = questions.length;
    const answered = questions.filter(q => q.is_solved).length;
    const pending = total - answered;

    const statValues = document.querySelectorAll('.stat-value');
    if (statValues.length >= 4) {
        // [0] is Students (updated in loadRoomDetails/loadQuestions)
        statValues[1].textContent = total;
        statValues[2].textContent = pending;
        statValues[3].textContent = answered;
    } else if (statValues.length === 3) {
        // Fallback for old layout
        statValues[0].textContent = total;
        statValues[1].textContent = pending;
        statValues[2].textContent = answered;
    }
}

function renderQuestionsList(questions, roomId, token) {
    const emptyState = document.querySelector('.empty-state');

    if (questions.length === 0) {
        emptyState.style.display = 'block';
        const existingList = document.getElementById('questions-list');
        if (existingList) existingList.innerHTML = '';
        return;
    }
    emptyState.style.display = 'none';

    let listContainer = document.getElementById('questions-list');
    if (!listContainer) {
        listContainer = document.createElement('div');
        listContainer.id = 'questions-list';
        listContainer.style.marginTop = '20px';

        const optionsRow = document.querySelector('.options-row');
        optionsRow.parentNode.insertBefore(listContainer, optionsRow.nextSibling);
    }
    listContainer.innerHTML = questions.map(q => `
        <div class="question-item" style="
            background: white; 
            padding: 20px; 
            margin-bottom: 15px; 
            border-radius: 10px;
            box-shadow: 0 2px 5px rgba(0,0,0,0.05);
            border-left: 5px solid ${q.is_solved ? '#28a745' : '#4169e1'};
            display: flex;
            justify-content: space-between;
            align-items: center;
        ">
            <div style="flex: 1;">
                <h3 style="margin-bottom: 5px; font-size: 16px;">
                    ${escapeHtml(q.title)}
                    ${q.is_solved ? '<span style="color: green; font-size: 12px; margin-left: 10px;">(SOLVED)</span>' : ''}
                </h3>
                <p style="color: #666; font-size: 13px;">
                    Asked by ${q.student_name || 'Anonymous'} • ${new Date(q.created_at).toLocaleTimeString()}
                </p>
                <div style="margin-top: 5px; font-weight: bold; color: #555;">
                    👍 ${countVotes(q)} Votes
                </div>
            </div>

            <div>
                ${!q.is_solved ? `
                    <button onclick="markAsSolved(${q.id}, '${token}')" style="
                        background: #28a745; 
                        color: white; 
                        border: none; 
                        padding: 8px 15px; 
                        border-radius: 5px; 
                        cursor: pointer;
                    ">
                        Mark as Done
                    </button>
                ` : `
                    <button disabled style="
                        background: #ccc; 
                        color: white; 
                        border: none; 
                        padding: 8px 15px; 
                        border-radius: 5px; 
                    ">
                        Done
                    </button>
                `}
            </div>
        </div>
    `).join('');
}

async function markAsSolved(questionId, token) {
    if (!confirm('Mark this question as answered?')) return;

    try {
        await fetch(`${API_BASE_URL}/questions/${questionId}/solve`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const urlParams = new URLSearchParams(window.location.search);
        loadQuestions(urlParams.get('room_id'), token);
    } catch (error) {
        alert('Error updating question');
    }
}

function escapeHtml(text) {
    if (!text) return '';
    return text.replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function countVotes(q) {
    return q.votes || 0;
}

async function closeRoomAndExport(roomId, token) {
    if (!confirm('Are you sure you want to CLOSE this session? Students will no longer be able to post questions, and a PDF report will be generated.')) {
        return;
    }

    try {
        // 1. Close the room on the backend
        const response = await fetch(`${API_BASE_URL}/rooms/${roomId}/close`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });

        if (!response.ok) {
            throw new Error('Failed to close room');
        }

        // 2. Generate PDF
        generatePDF();

        alert('Session closed successfully. PDF report is downloading.');

        // 3. Optional: Redirect back to creation page or update UI
        window.location.href = './create-room.html';

    } catch (error) {
        console.error('Error closing room:', error);
        alert('Failed to close room. Please try again.');
    }
}

function generatePDF() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF();

    const roomTitle = document.querySelector('.room-title h1').textContent;
    const roomCode = document.querySelector('.room-code').textContent;
    const date = new Date().toLocaleString();

    // Add Header
    doc.setFontSize(22);
    doc.text('QuestUp Session Report', 20, 20);

    doc.setFontSize(14);
    doc.text(`Room: ${roomTitle}`, 20, 35);
    doc.text(`Code: ${roomCode}`, 20, 45);
    doc.text(`Generated on: ${date}`, 20, 55);

    // Prepare table data
    const tableData = currentQuestions.map((q, index) => [
        index + 1,
        q.title,
        q.student_name || 'Anonymous',
        q.votes || 0,
        q.is_solved ? 'Solved' : 'Pending'
    ]);

    // Add Table
    doc.autoTable({
        startY: 65,
        head: [['#', 'Question', 'Student', 'Votes', 'Status']],
        body: tableData,
        theme: 'striped',
        headStyles: { fillStyle: [65, 105, 225] }, // Royal Blue
    });

    // Save the PDF
    doc.save(`QuestUp_Report_${roomCode}_${new Date().getTime()}.pdf`);
}










