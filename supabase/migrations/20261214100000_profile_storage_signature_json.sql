-- Allow signature JSON documents in the profile-avatars bucket (signature editor saves signature.json).
update storage.buckets
set public = true,
    file_size_limit = 2097152,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/json']
where id = 'profile-avatars';
