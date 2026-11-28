-- Active: 1795794006433@@127.0.0.1@5433@evenhub_db
DO $$
DECLARE
    v_me_id         UUID;
    v_org_id        UUID;
    v_vol_id        UUID;
    v_mem_id        UUID;

    v_role_admin    UUID;
    v_role_org      UUID;
    v_role_vol      UUID;
    v_role_mem      UUID;

    v_cat_tech      UUID;
    v_cat_workshop  UUID;
    v_cat_network   UUID;

    v_comm_1        UUID;
    v_comm_2        UUID;

    v_evt_1         UUID;
    v_evt_2         UUID;
    v_evt_3         UUID;

    v_reg_1         UUID;
    v_reg_2         UUID;
    v_reg_3         UUID;
BEGIN
    -- 1. Lấy tài khoản chính của bạn và nâng lên Super Admin
    SELECT id INTO v_me_id FROM users WHERE email = 'lqtrung11152005@gmail.com' LIMIT 1;
    IF v_me_id IS NULL THEN
        RAISE EXCEPTION 'Không tìm thấy user lqtrung11152005@gmail.com. Hãy đăng ký tài khoản này trước.';
    END IF;

    UPDATE users SET status = 'active', is_super_admin = TRUE, email_verified_at = COALESCE(email_verified_at, NOW())
    WHERE id = v_me_id;

    -- 2. Lấy Role IDs & Category IDs
    SELECT id INTO v_role_admin FROM roles WHERE code = 'community_admin';
    SELECT id INTO v_role_org   FROM roles WHERE code = 'event_organizer';
    SELECT id INTO v_role_vol   FROM roles WHERE code = 'volunteer';
    SELECT id INTO v_role_mem   FROM roles WHERE code = 'member';

    SELECT id INTO v_cat_tech     FROM event_categories WHERE slug = 'technology';
    SELECT id INTO v_cat_workshop FROM event_categories WHERE slug = 'workshops';
    SELECT id INTO v_cat_network  FROM event_categories WHERE slug = 'networking';

    -- 3. Tạo 3 tài khoản mẫu khác (mật khẩu giả để hiển thị trong Team/Participant/Analytics)
    INSERT INTO users (email, password_hash, full_name, status, email_verified_at)
    VALUES ('organizer.demo@eventhub.vn', 'demo_hash_not_for_login', 'Nguyễn Minh Khôi', 'active', NOW())
    ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
    RETURNING id INTO v_org_id;

    INSERT INTO users (email, password_hash, full_name, status, email_verified_at)
    VALUES ('volunteer.demo@eventhub.vn', 'demo_hash_not_for_login', 'Trần Thảo Vy', 'active', NOW())
    ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
    RETURNING id INTO v_vol_id;

    INSERT INTO users (email, password_hash, full_name, status, email_verified_at)
    VALUES ('member.demo@eventhub.vn', 'demo_hash_not_for_login', 'Lê Hoàng Nam', 'active', NOW())
    ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
    RETURNING id INTO v_mem_id;

    -- 4. Tạo 2 Cộng đồng
    INSERT INTO communities (name, slug, description, rules, location, is_public, created_by)
    VALUES (
        'Vietnam Rust & Web Community',
        'vietnam-rust-web',
        'Cộng đồng chia sẻ kiến thức Rust, PostgreSQL và React/TypeScript tại Việt Nam.',
        'Tôn trọng lẫn nhau, không spam, chia sẻ kiến thức có giá trị.',
        'TP. Hồ Chí Minh',
        TRUE,
        v_me_id
    )
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO v_comm_1;

    INSERT INTO communities (name, slug, description, location, is_public, created_by)
    VALUES (
        'Saigon Startup & Networking',
        'saigon-startup-networking',
        'Kết nối founder, lập trình viên và nhà thiết kế sản phẩm.',
        'Quận 1, TP. Hồ Chí Minh',
        TRUE,
        v_org_id
    )
    ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name
    RETURNING id INTO v_comm_2;

    -- 5. Gán thành viên & vai trò vào Cộng đồng 1
    INSERT INTO community_memberships (community_id, user_id, role_id, status) VALUES
        (v_comm_1, v_me_id,  v_role_admin, 'active'),
        (v_comm_1, v_org_id, v_role_org,   'active'),
        (v_comm_1, v_vol_id, v_role_vol,   'active'),
        (v_comm_1, v_mem_id, v_role_mem,   'active'),
        (v_comm_2, v_org_id, v_role_admin, 'active'),
        (v_comm_2, v_me_id,  v_role_mem,   'active')
    ON CONFLICT (community_id, user_id) DO NOTHING;

    -- 6. Tạo 3 Sự kiện mẫu
    -- Sự kiện 1: Công khai, sắp diễn ra (có Agenda & Speakers)
    INSERT INTO events (
        community_id, category_id, organizer_id, title, slug,
        short_description, full_description, format, venue_name, venue_address,
        start_time, end_time, capacity, requires_approval, waitlist_enabled,
        visibility, status, is_featured, published_at
    ) VALUES (
        v_comm_1, v_cat_tech, v_me_id,
        'Community Tech Meetup 2026: Full-stack Rust & React',
        'community-tech-meetup-2026',
        'Buổi gặp gỡ chuyên sâu về xây dựng hệ thống Backend hiệu năng cao với Rust Axum và PostgreSQL.',
        'Chương trình gồm 2 phiên chia sẻ kỹ thuật, Q&A trực tiếp cùng diễn giả và tiệc trà giao lưu cuối buổi.',
        'in_person', 'Hội trường Innovation Hub', '123 Lê Lợi, Quận 1, TP.HCM',
        NOW() + INTERVAL '5 days', NOW() + INTERVAL '5 days 3 hours',
        100, FALSE, TRUE, 'public', 'published', TRUE, NOW()
    )
    ON CONFLICT (community_id, slug) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO v_evt_1;

    -- Sự kiện 2: Workshop trực tuyến của Cộng đồng 2 (để bạn test vai trò Member đi đăng ký)
    INSERT INTO events (
        community_id, category_id, organizer_id, title, slug,
        short_description, full_description, format, online_meeting_url,
        start_time, end_time, capacity, requires_approval, waitlist_enabled,
        visibility, status, is_featured, published_at
    ) VALUES (
        v_comm_2, v_cat_workshop, v_org_id,
        'Workshop Thiết kế Hệ thống Phân quyền RBAC thực chiến',
        'workshop-rbac-thuc-chien',
        'Hướng dẫn thiết kế database và middleware phân quyền đa cấp cho ứng dụng SaaS.',
        'Phù hợp cho sinh viên năm cuối và kỹ sư Backend muốn tối ưu kiến trúc bảo mật.',
        'online', 'https://meet.google.com/demo-rbac-2026',
        NOW() + INTERVAL '10 days', NOW() + INTERVAL '10 days 2 hours',
        50, FALSE, TRUE, 'public', 'published', FALSE, NOW()
    )
    ON CONFLICT (community_id, slug) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO v_evt_2;

    -- Sự kiện 3: Bản nháp (Draft) để test nút "Xuất bản" trong Organizer Dashboard
    INSERT INTO events (
        community_id, category_id, organizer_id, title, slug,
        short_description, format, venue_name,
        start_time, end_time, capacity, visibility, status
    ) VALUES (
        v_comm_1, v_cat_network, v_me_id,
        'Year-End Tech Networking Party 2026',
        'year-end-tech-networking-2026',
        'Đêm giao lưu tổng kết năm dành cho thành viên cộng đồng.',
        'in_person', 'Rooftop Lounge Quận 3',
        NOW() + INTERVAL '20 days', NOW() + INTERVAL '20 days 4 hours',
        80, 'community_only', 'draft'
    )
    ON CONFLICT (community_id, slug) DO UPDATE SET title = EXCLUDED.title
    RETURNING id INTO v_evt_3;

    -- 7. Thêm Agenda & Speakers cho Sự kiện 1
    INSERT INTO event_agenda_items (event_id, title, start_time, end_time, location_or_room, display_order) VALUES
        (v_evt_1, 'Đón khách & Check-in QR', NOW() + INTERVAL '5 days', NOW() + INTERVAL '5 days 30 minutes', 'Sảnh chính', 1),
        (v_evt_1, 'Keynote: Rust Axum + SQLx trong Production', NOW() + INTERVAL '5 days 30 minutes', NOW() + INTERVAL '5 days 2 hours', 'Hội trường A', 2),
        (v_evt_1, 'Networking & Q&A', NOW() + INTERVAL '5 days 2 hours', NOW() + INTERVAL '5 days 3 hours', 'Khu vực Tea-break', 3);

    INSERT INTO event_speakers (event_id, name, role_title, bio, display_order) VALUES
        (v_evt_1, 'Nguyễn Minh Khôi', 'Principal Rust Engineer', '8 năm kinh nghiệm xây dựng hệ thống phân tán và Backend Rust.', 1),
        (v_evt_1, 'Trần Thảo Vy', 'Product Designer', 'Chuyên gia thiết kế Design System cho ứng dụng cộng đồng.', 2);

    -- 8. Tạo lượt đăng ký & Vé mẫu cho Sự kiện 1 (để Analytics & Check-in có số liệu)
    INSERT INTO event_registrations (registration_reference, event_id, user_id, attendee_full_name, attendee_email, status)
    VALUES ('REG-DEMO01', v_evt_1, v_mem_id, 'Lê Hoàng Nam', 'member.demo@eventhub.vn', 'confirmed')
    ON CONFLICT (registration_reference) DO UPDATE SET status = 'confirmed'
    RETURNING id INTO v_reg_1;

    INSERT INTO event_registrations (registration_reference, event_id, user_id, attendee_full_name, attendee_email, status)
    VALUES ('REG-DEMO02', v_evt_1, v_vol_id, 'Trần Thảo Vy', 'volunteer.demo@eventhub.vn', 'confirmed')
    ON CONFLICT (registration_reference) DO UPDATE SET status = 'confirmed'
    RETURNING id INTO v_reg_2;

    INSERT INTO tickets (ticket_reference, registration_id, event_id, user_id, qr_token_hash, status)
    VALUES ('EVT-DEMO01', v_reg_1, v_evt_1, v_mem_id, encode(digest('EVT-DEMO01-seed', 'sha256'), 'hex'), 'valid')
    ON CONFLICT (ticket_reference) DO NOTHING;

    INSERT INTO tickets (ticket_reference, registration_id, event_id, user_id, qr_token_hash, status, checked_in_at)
    VALUES ('EVT-DEMO02', v_reg_2, v_evt_1, v_vol_id, encode(digest('EVT-DEMO02-seed', 'sha256'), 'hex'), 'checked_in', NOW())
    ON CONFLICT (ticket_reference) DO NOTHING;

    -- 9. Tạo Thông báo mẫu cho bạn (Module 12)
    INSERT INTO notifications (recipient_user_id, category, notification_type, title, description, action_route, is_read) VALUES
        (v_me_id, 'events', 'event_published', 'Sự kiện đã được xuất bản', 'Community Tech Meetup 2026 đã mở đăng ký công khai.', '/events/' || v_evt_1, FALSE),
        (v_me_id, 'registrations', 'new_registration', 'Có người đăng ký mới', 'Lê Hoàng Nam vừa đăng ký tham gia Community Tech Meetup 2026.', '/manage/dashboard', FALSE),
        (v_me_id, 'security', 'role_assigned', 'Cấp quyền quản trị', 'Tài khoản của bạn đã được kích hoạt vai trò Super Admin.', '/manage/team', TRUE);

    -- 10. Tạo Nhật ký Audit Log mẫu (Module 11)
    INSERT INTO audit_logs (community_id, event_id, actor_user_id, actor_role_snapshot, action_category, action_type, description, result_status) VALUES
        (v_comm_1, v_evt_1, v_me_id, 'community_admin', 'event', 'event.published', 'Xuất bản sự kiện Community Tech Meetup 2026', 'success'),
        (v_comm_1, v_evt_1, v_vol_id, 'volunteer', 'checkin', 'ticket.checked_in', 'Check-in thành công vé #EVT-DEMO02', 'success'),
        (v_comm_1, NULL, v_me_id, 'community_admin', 'permission', 'member.role_changed', 'Gán vai trò Event Organizer cho Nguyễn Minh Khôi', 'success');
END $$;


SELECT e.id, e.title, e.status, c.name AS community_name
FROM events e
JOIN communities c ON c.id = e.community_id;

select* from users;


-- 1. Việt hóa tên và mô tả Vai trò (bảng roles)
UPDATE roles SET name = 'Quản trị hệ thống', description = 'Toàn quyền quản trị trên toàn bộ nền tảng' WHERE code = 'super_admin';
UPDATE roles SET name = 'Quản trị cộng đồng', description = 'Quản lý cộng đồng, thành viên, phân quyền và tất cả sự kiện' WHERE code = 'community_admin';
UPDATE roles SET name = 'Người tổ chức sự kiện', description = 'Tạo, chỉnh sửa, xuất bản và quản lý người tham gia sự kiện' WHERE code = 'event_organizer';
UPDATE roles SET name = 'Tình nguyện viên', description = 'Hỗ trợ quét mã QR check-in và điểm danh tại sự kiện' WHERE code = 'volunteer';
UPDATE roles SET name = 'Thành viên', description = 'Khám phá, đăng ký tham gia sự kiện và quản lý vé cá nhân' WHERE code = 'member';
UPDATE roles SET name = 'Khách', description = 'Xem thông tin các sự kiện công khai' WHERE code = 'guest';

-- 2. Việt hóa tên và mô tả Quyền hạn (bảng permissions)
-- Nhóm Quản lý sự kiện
UPDATE permissions SET name = 'Tạo sự kiện', description = 'Tạo mới sự kiện trong phạm vi được cấp quyền' WHERE name = 'Create events';
UPDATE permissions SET name = 'Chỉnh sửa sự kiện được giao', description = 'Cập nhật thông tin chi tiết của các sự kiện được phân công' WHERE name = 'Edit assigned events';
UPDATE permissions SET name = 'Quản lý lịch trình & địa điểm', description = 'Cập nhật lịch trình (agenda), các phiên và địa điểm tổ chức' WHERE name = 'Manage schedules and venues';
UPDATE permissions SET name = 'Hoãn hoặc hủy sự kiện', description = 'Tạm hoãn hoặc hủy các sự kiện đang hoạt động' WHERE name = 'Postpone or cancel events';
UPDATE permissions SET name = 'Xuất bản sự kiện', description = 'Công khai hoặc ẩn sự kiện khỏi danh sách khám phá' WHERE name = 'Publish events';

-- Nhóm Người tham gia
UPDATE permissions SET name = 'Gửi thông báo sự kiện', description = 'Gửi cập nhật tới danh sách người đã đăng ký tham gia' WHERE name = 'Send event announcements';
UPDATE permissions SET name = 'Phê duyệt đăng ký', description = 'Duyệt hoặc từ chối các đơn đăng ký đang chờ xử lý' WHERE name = 'Approve registrations';
UPDATE permissions SET name = 'Xuất báo cáo được phép', description = 'Xuất danh sách người tham gia ra file CSV' WHERE name = 'Export authorized reports';
UPDATE permissions SET name = 'Quản lý danh sách chờ', description = 'Đẩy người từ danh sách chờ (Waitlist) lên chính thức' WHERE name = 'Manage waitlists';
UPDATE permissions SET name = 'Xem danh sách người tham gia', description = 'Xem thông tin và trạng thái đăng ký của người tham dự' WHERE name = 'View participant lists';

-- Nhóm Check-in
UPDATE permissions SET name = 'Quét mã QR Check-in', description = 'Quét vé điện tử để xác nhận người tham dự đến sự kiện' WHERE name = 'Scan QR tickets';
UPDATE permissions SET name = 'Check-in thủ công', description = 'Điểm danh người tham dự bằng mã vé hoặc họ tên' WHERE name = 'Manual check-in';
UPDATE permissions SET name = 'Xem thống kê check-in', description = 'Theo dõi tỷ lệ và tiến độ điểm danh theo thời gian thực' WHERE name = 'View check-in analytics';

-- Nhóm Quản trị cộng đồng & Phân quyền
UPDATE permissions SET name = 'Quản lý thành viên', description = 'Xem, tạm khóa hoặc xóa thành viên khỏi cộng đồng' WHERE name = 'Manage community members';
UPDATE permissions SET name = 'Phân quyền & gán vai trò', description = 'Thay đổi vai trò và tùy chỉnh quyền riêng cho từng thành viên' WHERE name = 'Assign roles and permissions';
UPDATE permissions SET name = 'Quản lý lời mời', description = 'Tạo, gửi và thu hồi lời mời tham gia cộng đồng' WHERE name = 'Manage invitations';
UPDATE permissions SET name = 'Cài đặt cộng đồng', description = 'Chỉnh sửa thông tin, quy tắc và cấu hình của cộng đồng' WHERE name = 'Manage community settings';
UPDATE permissions SET name = 'Xem nhật ký hoạt động', description = 'Tra cứu lịch sử thao tác và kiểm toán (Audit Log)' WHERE name = 'View audit logs';
UPDATE permissions SET name = 'Xem thống kê & báo cáo', description = 'Truy cập bảng phân tích hiệu suất sự kiện và cộng đồng' WHERE name = 'View analytics';

-- Nhóm Check-in
UPDATE permissions SET name = 'Quét vé QR', description = 'Quét mã QR vé điện tử để check-in người tham dự' WHERE code = 'checkin.scan';
UPDATE permissions SET name = 'Xác nhận check-in', description = 'Xác nhận người tham dự đã đến sự kiện' WHERE code = 'checkin.confirm';
UPDATE permissions SET name = 'Tìm kiếm người tham dự', description = 'Tra cứu nhanh thông tin người tham dự tại khu vực check-in' WHERE code = 'checkin.search';
UPDATE permissions SET name = 'Chỉnh sửa lịch sử điểm danh', description = 'Điều chỉnh hoặc khắc phục sai sót trong bản ghi check-in' WHERE code = 'checkin.correct';

-- Nhóm Cộng đồng & Thành viên
UPDATE permissions SET name = 'Mời thành viên', description = 'Tạo và gửi lời mời tham gia cộng đồng' WHERE code = 'community.invite';
UPDATE permissions SET name = 'Phân công tình nguyện viên', description = 'Gán và phân công tình nguyện viên hỗ trợ sự kiện' WHERE code LIKE 'community.assign_voluntee%';
UPDATE permissions SET name = 'Thay đổi vai trò thành viên', description = 'Cập nhật vai trò và quyền hạn của thành viên trong cộng đồng' WHERE code = 'community.change_role';
UPDATE permissions SET name = 'Tạm khóa hoặc xóa thành viên', description = 'Đình chỉ hoạt động hoặc xóa thành viên khỏi cộng đồng' WHERE code LIKE 'community.suspend_memb%';

-- Nhóm Thống kê & Báo cáo
UPDATE permissions SET name = 'Xem thống kê sự kiện', description = 'Xem các chỉ số tổng quan về hiệu suất sự kiện' WHERE code = 'analytics.view_stats';
UPDATE permissions SET name = 'Xem báo cáo điểm danh', description = 'Theo dõi tỷ lệ tham dự và tiến độ check-in thực tế' WHERE code = 'analytics.view_attendance';
UPDATE permissions SET name = 'Xem phân tích đăng ký', description = 'Truy cập số liệu phân tích lượt đăng ký sự kiện' WHERE code LIKE 'analytics.view_registration%';
UPDATE permissions SET name = 'Xuất báo cáo', description = 'Xuất và tải xuống các báo cáo thống kê' WHERE code = 'analytics.export';

SELECT code, name FROM permissions;