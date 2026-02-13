document.addEventListener('DOMContentLoaded', () => {

    const token = localStorage.getItem('teacherToken');

    if (!token) {
        window.location.href = './teacher-login.html';
        return;
    }

    const teacherName = localStorage.getItem('teacherName');
    const headerTitle = document.querySelector('.dashboard-header h1');
    if (teacherName && headerTitle) {
        headerTitle.innerHTML = `Welcome, <span style="color: #4169e1">${teacherName}</span>`;
    }

    const logoutBtn = document.getElementById('logoutBtn');
    if (logoutBtn) {
        logoutBtn.addEventListener('click', (e) => {
            e.preventDefault();
            localStorage.removeItem('teacherToken');
            localStorage.removeItem('teacherName');
            localStorage.removeItem('teacherId');
            window.location.href = '../index.html';
        });
    }
    const createButton = document.querySelector('.create-button-link');

    if (createButton) {
        createButton.addEventListener('click', async (e) => {
            e.preventDefault();

            const titleInput = document.getElementById('sessionTitle');
            const sessionTitle = titleInput.value.trim();

            if (!sessionTitle) {
                alert('Please enter a session title (e.g. Physics Class)');
                return;
            }

            const originalText = createButton.textContent;
            createButton.textContent = 'Creating...';

            try {
                const response = await fetch(`${API_BASE_URL}/rooms`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({
                        title: sessionTitle,
                        subject_id: null
                    })
                });

                const data = await response.json();

                // Handle cases where the backend returns soft errors (200 OK but success: false)
                if (data.success === false) {
                    console.error('API Error:', data);
                    alert(data.detail || 'Failed to create room.');
                    createButton.textContent = originalText;

                    // If unauthorized, redirect to login
                    if (data.detail === 'Unauthorized') {
                        window.location.href = './teacher-login.html';
                    }
                    return;
                }

                if (response.ok) {
                    let roomId;
                    if (data.success === true && data.room) {
                        roomId = data.room.id;
                    } else if (data.id) {
                        roomId = data.id;
                    }

                    if (roomId !== undefined && roomId !== null) {
                        window.location.href = `./teacher-dashboard.html?room_id=${roomId}`;
                    } else {
                        console.error('Unexpected Server Response:', data);
                        alert(`Created room but could not find ID. Server returned: ${JSON.stringify(data)}`);
                        createButton.textContent = originalText;
                    }
                } else {
                    console.error('HTTP Error:', data);
                    alert(data.detail || 'Failed to create room. Please try again.');
                    createButton.textContent = originalText;
                }

            } catch (error) {
                console.error('Error creating room:', error);
                alert('Server error. Check backend connection.');
                createButton.textContent = originalText;
            }
        });
    }

    // Load existing rooms
    loadMyRooms(token);
});

async function loadMyRooms(token) {
    const sessionsList = document.getElementById('sessionsList');
    const emptyState = document.querySelector('.empty-state');

    try {
        const response = await fetch(`${API_BASE_URL}/rooms/my-rooms`, {
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();

        if (response.ok && data.success) {
            const rooms = data.rooms || [];

            if (rooms.length > 0) {
                emptyState.style.display = 'none';
                sessionsList.style.display = 'grid';
                renderRooms(rooms);
            } else {
                emptyState.style.display = 'block';
                sessionsList.style.display = 'none';
            }
        }
    } catch (error) {
        console.error('Error loading rooms:', error);
    }
}

function renderRooms(rooms) {
    const sessionsList = document.getElementById('sessionsList');
    sessionsList.innerHTML = rooms.map(room => `
        <div class="session-card" onclick="window.location.href='./teacher-dashboard.html?room_id=${room.id}'">
            <div class="session-card-header">
                <h3 class="session-card-title">${escapeHtml(room.title)}</h3>
                <span class="status-badge ${room.is_open ? 'status-active' : 'status-closed'}">
                    ${room.is_open ? 'Active' : 'Closed'}
                </span>
            </div>
            
            <div class="room-code-display">
                <span class="room-code-label">Room Code</span>
                <div class="room-code-value">${room.room_code}</div>
            </div>
            
            <div class="session-card-footer">
                <div class="session-stat">
                    👤 <span>${room.participant_count}</span> Participants
                </div>
                <div class="session-stat">
                    ❓ <span>${room.question_count}</span> Questions
                </div>
            </div>
        </div>
    `).join('');
}

function escapeHtml(text) {
    if (!text) return '';
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}
