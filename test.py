from app.config import settings


print (settings().aws_access_key_id)
print ("Region : " , settings().aws_region)
